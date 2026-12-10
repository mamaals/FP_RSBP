// Counts (full graph only)
MATCH (n:IndusSeerFull) RETURN labels(n) AS labels, count(*) AS nodes ORDER BY nodes DESC;
MATCH (:IndusSeerFull)-[r]->(:IndusSeerFull) RETURN type(r) AS relationship, count(*) AS records;
MATCH (:IndusSeerFull)-[u:USES]->(:IndusSeerFull) RETURN u.audit_verdict, count(*) ORDER BY count(*) DESC;
// Full graph: limit for visualization, not for import.
MATCH p=(:IndusSeerFull)-[]->(:IndusSeerFull) RETURN p LIMIT 300;
// Role exploration including all evidence statuses
MATCH p=(r:Role:IndusSeerFull)-[:PERFORMS]->(:TechnicalTask:IndusSeerFull)-[:USES]->(:Concept:IndusSeerFull)<-[:COVERS]-(:Course:IndusSeerFull) WHERE r.name='Web Developers' RETURN p;
// More conservative evidence-only candidate paths (not human-validated)
MATCH (r:Role:IndusSeerFull)-[:PERFORMS]->(t:TechnicalTask:IndusSeerFull)-[u:USES]->(c:Concept:IndusSeerFull)<-[v:COVERS]-(m:Course:IndusSeerFull)
WHERE r.name='Data Scientists' AND u.audit_verdict IN ['PASS','VERIFIED','CONTEXTUAL'] AND u.concept_name_conflict=false
RETURN DISTINCT t.name AS task,c.name AS concept,m.name AS course,u.evidence_url AS evidence,u.audit_verdict AS verdict,v.coverage_status AS course_coverage;
// Reverse mapping
MATCH p=(m:Course:IndusSeerFull)-[:COVERS]->(:Concept:IndusSeerFull)<-[:USES]-(:TechnicalTask:IndusSeerFull)<-[:PERFORMS]-(:Role:IndusSeerFull) WHERE m.name='Computer Network' RETURN p;
// Inspect conflicts
MATCH (t:TechnicalTask:IndusSeerFull)-[u:USES]->(c:Concept:IndusSeerFull) WHERE u.concept_name_conflict RETURN t.name,u.source_concept_name,c.name,u.record_key,u.audit_verdict;
// Tasks missing role links
MATCH (t:TechnicalTask:IndusSeerFull) WHERE NOT EXISTS { MATCH (:Role:IndusSeerFull)-[:PERFORMS]->(t) } RETURN t.id,t.name;
