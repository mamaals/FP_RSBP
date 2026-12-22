import { getDriver, readGraph, writeGraph } from "../lib/db.ts";
import { embedText, resolveProviders } from "../lib/embeddings.ts";
import { kindNames, kinds } from "../lib/model.ts";
import { RAG_FULLTEXT_INDEX, RAG_VECTOR_INDEX, ragQueries } from "../lib/rag-queries.ts";

type NeighborRow = {
  rel: string | null;
  kind: string | null;
  name: string | null;
};

type NodeIndexInput = {
  key: string;
  text: string;
};

function buildNodeRagText(
  labels: string[],
  props: Record<string, unknown>,
  neighbors: NeighborRow[],
): string {
  const kind = kinds.find((candidate) => labels.includes(candidate));
  const kindLabel = kind ? kindNames[kind] : "Entity";
  const parts: string[] = [
    `${kindLabel}: ${String(props.name ?? "")}`,
  ];

  if (typeof props.name_id === "string" && props.name_id.trim()) {
    parts.push(`Indonesian name: ${props.name_id.trim()}`);
  }
  if (typeof props.description === "string" && props.description.trim()) {
    parts.push(`Description: ${props.description.trim()}`);
  }
  if (typeof props.raw_task === "string" && props.raw_task.trim()) {
    parts.push(`Task detail: ${props.raw_task.trim()}`);
  }
  if (typeof props.soc_code === "string" && props.soc_code.trim()) {
    parts.push(`SOC code: ${props.soc_code.trim()}`);
  }

  const neighborSummaries = neighbors
    .filter((item) => item.rel && item.name)
    .slice(0, 40)
    .map((item) => `${item.rel} ${item.kind ?? "Entity"} ${item.name}`);

  if (neighborSummaries.length > 0) {
    parts.push(`Connections: ${neighborSummaries.join("; ")}`);
  }

  return parts.join(". ");
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function main() {
  const providers = resolveProviders();
  console.log(
    `[rag:index] Provider: ${providers.embeddingProvider} (${providers.embeddingModel})`,
  );

  try {
    const records = await readGraph((query) => query(ragQueries.entityNeighborhoodText));
    const inputs: NodeIndexInput[] = [];

    for (const record of records) {
      const labels = record.get("labels");
      const props = record.get("properties");
      const neighbors = record.get("neighbors");
      if (!Array.isArray(labels) || !props || typeof props !== "object") continue;

      const typedProps = props as Record<string, unknown>;
      const key = typedProps.graph_key;
      if (typeof key !== "string" || !key) continue;

      const text = buildNodeRagText(
        labels.map(String),
        typedProps,
        Array.isArray(neighbors) ? (neighbors as NeighborRow[]) : [],
      );
      inputs.push({ key, text });
    }

    console.log(`[rag:index] Loaded ${inputs.length} :IndusSeerFull nodes.`);
    if (inputs.length === 0) {
      console.warn("[rag:index] No :IndusSeerFull nodes found. Nothing to index.");
      return;
    }

    const embeddedRows: Array<{ key: string; text: string; embedding: number[]; provider: string; model: string }> = [];
    let dimensions = 256;
    const defaultConcurrency = providers.embeddingProvider === "local" ? 16 : 2;
    const requestedConcurrency = Number(process.env.RAG_INDEX_CONCURRENCY ?? defaultConcurrency);
    const embedBatchSize = Number.isInteger(requestedConcurrency) && requestedConcurrency >= 1 && requestedConcurrency <= 16
      ? requestedConcurrency : defaultConcurrency;
    console.log(`[rag:index] Embedding concurrency: ${embedBatchSize}`);

    for (let i = 0; i < inputs.length; i += embedBatchSize) {
      const batch = inputs.slice(i, i + embedBatchSize);
      const results = await Promise.all(
        batch.map(async (item) => {
          const result = await embedText(item.text, { strict: true }).catch(error => {
            throw new Error(`Node ${item.key}: ${error instanceof Error ? error.message : "Embedding failed."} No embeddings written. Configure a local embedding provider or resolve the API issue before retrying.`);
          });
          if (result.provider !== providers.embeddingProvider || result.model !== providers.embeddingModel) {
            throw new Error("Embedding provider failed or changed. No embeddings written; fix provider or explicitly select local and rerun.");
          }
          return { key: item.key, text: item.text, embedding: result.vector, dimensions: result.dimensions, provider: result.provider, model: result.model };
        }),
      );
      for (const row of results) {
        if (embeddedRows.length && row.dimensions !== dimensions) throw new Error("Inconsistent embedding dimensions.");
        dimensions = row.dimensions;
        embeddedRows.push({ key: row.key, text: row.text, embedding: row.embedding, provider: row.provider, model: row.model });
      }
      if ((i + embedBatchSize) % 80 === 0 || i + embedBatchSize >= inputs.length) {
        console.log(`[rag:index] Embedded ${Math.min(i + embedBatchSize, inputs.length)}/${inputs.length} nodes (dims=${dimensions}).`);
      }
    }

    const writeBatchSize = 50;
    for (let i = 0; i < embeddedRows.length; i += writeBatchSize) {
      const batch = embeddedRows.slice(i, i + writeBatchSize);
      await writeGraph((query) => query(ragQueries.setNodeEmbedding, { rows: batch }));
    }
    console.log(`[rag:index] Wrote rag_text and rag_embedding to ${embeddedRows.length} nodes.`);

    const existingVecRows = await readGraph((query) => query(ragQueries.vectorIndexConfig));
    if (existingVecRows.length > 0) {
      const options = existingVecRows[0].get("options") as { indexConfig?: Record<string, unknown> } | undefined;
      const existingDims = Number(options?.indexConfig?.["vector.dimensions"] ?? 0);
      if (existingDims > 0 && existingDims !== dimensions) {
        console.log(`[rag:index] Dropping ${RAG_VECTOR_INDEX} due to dimension change (${existingDims} -> ${dimensions}).`);
        await writeGraph((query) => query(ragQueries.dropVectorIndex));
      }
    }

    await writeGraph((query) => query(ragQueries.createFulltextIndex));
    await writeGraph((query) => query(ragQueries.createVectorIndex(dimensions)));
    console.log(`[rag:index] Ensured ${RAG_FULLTEXT_INDEX} and ${RAG_VECTOR_INDEX} (dims=${dimensions}).`);

    for (let attempt = 0; attempt < 30; attempt++) {
      const statusRows = await readGraph((query) => query(ragQueries.indexStatus));
      const states = new Map(
        statusRows.map((row) => [String(row.get("name") ?? ""), String(row.get("state") ?? "")]),
      );
      const vecState = states.get(RAG_VECTOR_INDEX);
      const ftState = states.get(RAG_FULLTEXT_INDEX);
      if (vecState === "ONLINE" && ftState === "ONLINE") {
        console.log(`[rag:index] Both indexes are ONLINE.`);
        return;
      }
      await sleep(500);
    }
    console.log("[rag:index] Indexes created; Neo4j may still be populating in the background.");
  } finally {
    await getDriver().close();
  }
}

await main();

