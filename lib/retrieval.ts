import { kindNames, kinds } from "./model.ts";
import type { Catalog, Entity, FactPath, Mode, Properties, Relation } from "./model.ts";
import { passesEvidence } from "./evidence.ts";
import { scope } from "./queries.ts";
import { reason } from "./reasoning.ts";

export type RecordResult = { get: (key: string) => unknown };
export type Query = (cypher: string, params?: Record<string, string | string[]>) => Promise<RecordResult[]>;

type NodeRow = { labels: string[]; properties: Properties };
type EdgeRow = { type: Relation["type"]; properties: Properties; from: string; to: string; elementId: string };
const relationshipTypes = new Set(["PERFORMS", "USES", "COVERS", "PART_OF"]);

function entity(row: NodeRow): Entity {
  const { graph_key, id, name, ...properties } = row.properties;
  const kind = kinds.find((candidate) => row.labels.includes(candidate));
  if (!kind || !graph_key || !id || !name) throw new Error("Invalid IndusSeer entity.");
  return { key: String(graph_key), id: String(id), name: String(name), kind, properties: Object.fromEntries(Object.entries(properties).filter(([key]) => !key.startsWith("rag_"))) };
}

function path(raw: { nodes: NodeRow[]; edges: EdgeRow[] }): FactPath {
  return {
    nodes: raw.nodes.map(entity),
    edges: raw.edges.map((edge) => {
      if (!relationshipTypes.has(edge.type)) throw new Error("Unknown IndusSeer relationship.");
      return {
        key: String(edge.properties.record_key || edge.elementId),
        type: edge.type, from: edge.from, to: edge.to,
        properties: Object.fromEntries(Object.entries(edge.properties).filter(([key]) => !key.startsWith("raw_"))),
      };
    }),
  };
}

async function paths(query: Query, cypher: string, params: Record<string, string | string[]>) {
  return (await query(cypher, params)).map((row) => path(row.get("path") as Parameters<typeof path>[0]));
}

function nodeFromRecord(record: RecordResult): Entity {
  return entity({ labels: record.get("labels") as string[], properties: record.get("properties") as Properties });
}

function conceptKeys(rows: FactPath[], position: number) {
  return [...new Set(rows.map(({ nodes }) => nodes.at(position)!.key))];
}

export async function getCatalog(query: Query): Promise<Catalog> {
  const entities = (await query(scope.catalog)).map(nodeFromRecord);
  const counts: Catalog["counts"] = {};
  for (const row of await query(scope.counts)) {
    for (const kind of row.get("kinds") as string[]) {
      if (kinds.includes(kind as Entity["kind"])) counts[kind as Entity["kind"]] = Number(row.get("total"));
    }
  }
  const [relationships] = await query(scope.relationships);
  return { entities, counts, relationships: Number(relationships.get("total")) };
}

export async function getExploration(query: Query, key: string, mode: Mode) {
  const [record] = await query(scope.root, { key });
  if (!record) return null;
  const root = nodeFromRecord(record);
  if (!["Role", "Course", "Concept"].includes(root.kind)) return null;

  const indirectAvailable = (await query(scope.indirect)).length > 0;
  if (root.kind === "Role") {
    const performs = await paths(query, scope.performs, { key });
    const work = await paths(query, scope.roleWork, { key });
    const keys = conceptKeys(work, -1);
    const covers = await paths(query, scope.coversByConcept, { keys });
    const taxonomy = await paths(query, scope.taxonomy, { keys });
    return reason(root, { work, performs, covers, taxonomy, indirectAvailable }, mode);
  }

  const covers = root.kind === "Course"
    ? await paths(query, scope.coversByCourse, { key })
    : await paths(query, scope.coversByConcept, { keys: [key] });
  const keys = root.kind === "Course" ? conceptKeys(covers, 1) : [key];
  const work = await paths(query, scope.academicWork, { keys });
  const unlinkedWork = await paths(query, scope.unlinkedWork, { keys });
  const taxonomy = await paths(query, scope.taxonomy, { keys });
  return reason(root, { work, unlinkedWork, performs: [], covers, taxonomy, indirectAvailable }, mode);
}

export async function getNeighborhood(query: Query, key: string, mode: Mode, offset: number, search: string) {
  const term = search.toLowerCase();
  const neighbors = (await paths(query, scope.neighborhood, { key })).filter((path) => {
    const [edge] = path.edges;
    const origin = path.nodes.find((node) => node.key === edge.from);
    const other = path.nodes[1];
    return passesEvidence(edge, mode, origin?.kind) &&
      (!term || `${other.name} ${other.id} ${kindNames[other.kind]} ${edge.type}`.toLowerCase().includes(term));
  });
  const limit = 20;
  return { paths: neighbors.slice(offset, offset + limit), hasMore: offset + limit < neighbors.length };
}

