const PATH = `{
  nodes: [n IN nodes(p) | {labels: labels(n), properties: properties(n)}],
  edges: [rel IN relationships(p) |
    {type: type(rel), elementId: elementId(rel), properties: properties(rel),
     from: startNode(rel).graph_key, to: endNode(rel).graph_key}]
} AS path`;

export const scope = {
  catalog: `MATCH (n:IndusSeerFull)
    WHERE n:Role OR n:Course OR n:Concept
    RETURN labels(n) AS labels, properties(n) AS properties
    ORDER BY toLower(n.name), n.graph_key`,
  counts: `MATCH (n:IndusSeerFull)
    RETURN [label IN labels(n) WHERE label <> 'IndusSeerFull'] AS kinds, count(n) AS total`,
  relationships: `MATCH (:IndusSeerFull)-[r]->(:IndusSeerFull) RETURN count(r) AS total`,
  root: `MATCH (n:IndusSeerFull {graph_key: $key})
    RETURN labels(n) AS labels, properties(n) AS properties`,
  performs: `MATCH p=(:Role:IndusSeerFull {graph_key: $key})-[:PERFORMS]->(:TechnicalTask:IndusSeerFull)
    RETURN ${PATH}`,
  roleWork: `MATCH p=(:Role:IndusSeerFull {graph_key: $key})-[:PERFORMS]->
    (:TechnicalTask:IndusSeerFull)-[:USES]->(first:Concept:IndusSeerFull)-[:USES*0..2]->(last:Concept:IndusSeerFull)
    WHERE all(n IN nodes(p)[2..] WHERE n:Concept AND n:IndusSeerFull
      AND single(other IN nodes(p)[2..] WHERE other = n))
    RETURN ${PATH}`,
  academicWork: `UNWIND $keys AS key
    MATCH (last:Concept:IndusSeerFull {graph_key: key})
    MATCH p=(:Role:IndusSeerFull)-[:PERFORMS]->
    (:TechnicalTask:IndusSeerFull)-[:USES]->(first:Concept:IndusSeerFull)-[:USES*0..2]->(last)
    WHERE all(n IN nodes(p)[2..] WHERE n:Concept AND n:IndusSeerFull
      AND single(other IN nodes(p)[2..] WHERE other = n))
    RETURN ${PATH}`,
  unlinkedWork: `UNWIND $keys AS key
    MATCH (c:Concept:IndusSeerFull {graph_key: key})
    MATCH p=(t:TechnicalTask:IndusSeerFull)-[:USES]->(c)
    WHERE NOT EXISTS { MATCH (:Role:IndusSeerFull)-[:PERFORMS]->(t) }
    RETURN ${PATH}`,
  coversByCourse: `MATCH p=(:Course:IndusSeerFull {graph_key: $key})-[:COVERS]->(:Concept:IndusSeerFull)
    RETURN ${PATH}`,
  coversByConcept: `UNWIND $keys AS key
    MATCH (c:Concept:IndusSeerFull {graph_key: key})
    MATCH p=(:Course:IndusSeerFull)-[:COVERS]->(c)
    RETURN ${PATH}`,
  taxonomy: `UNWIND $keys AS key
    MATCH (c:Concept:IndusSeerFull {graph_key: key})
    MATCH p=(c)-[:PART_OF]->(:KnowledgeUnit:IndusSeerFull)-[:PART_OF]->(:KnowledgeArea:IndusSeerFull)
    RETURN ${PATH}`,
  indirect: `MATCH (:Concept:IndusSeerFull)-[:USES]->(:Concept:IndusSeerFull) RETURN true AS found LIMIT 1`,
  neighborhood: `MATCH p=(n:IndusSeerFull {graph_key: $key})-[r]-(other:IndusSeerFull)
    WHERE type(r) IN ['PERFORMS', 'USES', 'COVERS', 'PART_OF']
    RETURN ${PATH}
    ORDER BY toLower(other.name), other.graph_key, r.record_key, elementId(r)`,
};
