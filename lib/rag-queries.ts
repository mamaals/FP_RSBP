export const RAG_VECTOR_INDEX = "indusseer_entity_vec";
export const RAG_FULLTEXT_INDEX = "indusseer_entity_ft";

export const ragQueries = {
  indexStatus: `SHOW INDEXES YIELD name, type, state
    WHERE name IN ['indusseer_entity_vec', 'indusseer_entity_ft']
    RETURN name, type, state`,

  vectorIndexConfig: `SHOW INDEXES YIELD name, options
    WHERE name = 'indusseer_entity_vec'
    RETURN name, options`,

  indexedCount: `MATCH (n:IndusSeerFull)
    RETURN count(n) AS total, count(n.rag_embedding) AS indexed`,

  compatibleCount: `MATCH (n:IndusSeerFull)
    WHERE n.rag_embedding_provider = $provider AND n.rag_embedding_model = $model
      AND size(n.rag_embedding) = $dimensions
    RETURN count(n) AS compatible`,

  entityNames: `MATCH (n:IndusSeerFull)
    RETURN labels(n) AS labels, {graph_key: n.graph_key, id: n.id, name: n.name,
      name_id: n.name_id} AS properties`,

  vectorSearch: `CALL db.index.vector.queryNodes('indusseer_entity_vec', toInteger($k), $vector)
    YIELD node, score
    WHERE node:IndusSeerFull AND node.rag_embedding_provider = $provider AND node.rag_embedding_model = $model
    RETURN labels(node) AS labels, properties(node) AS properties, score`,

  fulltextSearch: `CALL db.index.fulltext.queryNodes('indusseer_entity_ft', $luceneQuery)
    YIELD node, score
    WHERE node:IndusSeerFull
    RETURN labels(node) AS labels, properties(node) AS properties, score
    LIMIT toInteger($k)`,

  allEntities: `MATCH (n:IndusSeerFull)
    RETURN labels(n) AS labels, properties(n) AS properties`,

  entityNeighborhoodText: `MATCH (n:IndusSeerFull)
    OPTIONAL MATCH (n)-[r]-(m:IndusSeerFull)
    RETURN labels(n) AS labels, properties(n) AS properties,
      collect(DISTINCT {rel: type(r), kind: [l IN labels(m) WHERE l <> 'IndusSeerFull'][0], name: m.name}) AS neighbors`,

  resolveAnchorRoots: `MATCH p=(n:IndusSeerFull {graph_key: $key})-[r:PERFORMS|USES|COVERS|PART_OF*1..2]-(m:IndusSeerFull)
    WHERE m:Role OR m:Course OR m:Concept
    RETURN m.graph_key AS key, [l IN labels(m) WHERE l <> 'IndusSeerFull'][0] AS kind, min(length(p)) AS hops
    ORDER BY hops, key LIMIT 4`,

  setNodeEmbedding: `UNWIND $rows AS row
    MATCH (n:IndusSeerFull {graph_key: row.key})
    SET n.rag_text = row.text, n.rag_embedding = row.embedding,
        n.rag_embedding_provider = row.provider, n.rag_embedding_model = row.model`,

  createFulltextIndex: `CREATE FULLTEXT INDEX indusseer_entity_ft IF NOT EXISTS
    FOR (n:IndusSeerFull) ON EACH [n.name, n.name_id, n.description, n.raw_task, n.rag_text]`,

  dropVectorIndex: `DROP INDEX indusseer_entity_vec IF EXISTS`,

  createVectorIndex(dimensions: number): string {
    if (!Number.isInteger(dimensions) || dimensions <= 0 || dimensions > 4096) {
      throw new Error(`Invalid vector index dimensions: ${dimensions}`);
    }
    return `CREATE VECTOR INDEX indusseer_entity_vec IF NOT EXISTS
      FOR (n:IndusSeerFull) ON (n.rag_embedding)
      OPTIONS { indexConfig: { \`vector.dimensions\`: ${dimensions}, \`vector.similarity_function\`: 'cosine' } }`;
  },
};

