import { test } from "node:test";
import { equal, ok } from "node:assert/strict";
import { cosineSimilarity, expandBilingualTokens, localEmbed, resolveProviders } from "../lib/embeddings.ts";
import type { Entity, FactPath, Kind, Properties, Relation } from "../lib/model.ts";
import { scope } from "../lib/queries.ts";
import { askGraphRag, buildGroundedAnswer, detectLanguage, fuseRankings, getRagStatus } from "../lib/rag.ts";
import type { RagQuery } from "../lib/rag.ts";
import { ragQueries } from "../lib/rag-queries.ts";

function record(values: Record<string, unknown>) {
  return { get: (key: string) => values[key] };
}

function makeEntity(kind: Kind, id: string, name: string, properties: Properties = {}): Entity {
  return { kind, id, key: `${kind}:${id}`, name, properties };
}

function nodeRow(entity: Entity, extra: Record<string, unknown> = {}) {
  return {
    labels: ["IndusSeerFull", entity.kind],
    properties: { graph_key: entity.key, id: entity.id, name: entity.name, ...entity.properties, ...extra },
  };
}

function pathRow(value: FactPath) {
  return record({
    path: {
      nodes: value.nodes.map((node) => nodeRow(node)),
      edges: value.edges.map((edge) => ({
        ...edge,
        elementId: edge.key,
        properties: { ...edge.properties, record_key: edge.key },
      })),
    },
  });
}

const roleDb = makeEntity("Role", "15-1243.00", "Database Architects");
const taskDb = makeEntity("TechnicalTask", "T100", "Database Schema Design");
const conceptRelDb = makeEntity("Concept", "C381", "Relational Database");
const conceptQueryOpt = makeEntity("Concept", "C099", "Query Optimization");
const courseDb = makeEntity("Course", "CS201", "Database Management");
const courseGraphics = makeEntity("Course", "CS301", "Computer Graphics");
const unitDb = makeEntity("KnowledgeUnit", "DM-Modeling", "Data Modeling");
const areaDb = makeEntity("KnowledgeArea", "DM", "Data Management");

const verifiedUsesProps: Properties = {
  audit_verdict: "VERIFIED",
  evidence_url: "https://example.org/evidence/db-schema",
  source_retrieval: "Verified against O*NET task documentation",
  section: "Database Design",
  concept_name_conflict: false,
  human_review_complete: true,
};

const indirectUsesProps: Properties = {
  audit_verdict: "VERIFIED",
  evidence_url: "https://example.org/evidence/query-opt",
  source_retrieval: "Verified against syllabus",
  section: "Optimization",
  concept_name_conflict: false,
  human_review_complete: true,
};

const verifiedCoversProps: Properties = {
  source_name: "ITS Module Handbook",
  source_page: "42",
  syllabus_evidence: "Relational Database and Query Optimization",
  coverage_status: "Explicit / close equivalent",
  evidence_url: "https://example.org/syllabus/cs201",
};

const unreviewedCoversProps: Properties = {
  source_name: "Draft Notes",
  source_page: "7",
  syllabus_evidence: "Possible overlap",
  coverage_status: "Inferred subtopic",
  evidence_url: "javascript:alert(1)",
};

test("bilingual local embeddings map Indonesian queries to English domain entities", () => {
  const tokens = expandBilingualTokens("Mata kuliah apa yang berkaitan dengan basis data?");
  ok(tokens.includes("course"));
  ok(tokens.includes("database"));

  const queryVec = localEmbed("mata kuliah basis data");
  const dbVec = localEmbed("Course: Database Management Relational Database");
  const gfxVec = localEmbed("Course: Computer Graphics Rendering Shaders");

  const norm = Math.sqrt(queryVec.reduce((sum, value) => sum + value * value, 0));
  ok(Math.abs(norm - 1) < 1e-6);

  const simDb = cosineSimilarity(queryVec, dbVec);
  const simGfx = cosineSimilarity(queryVec, gfxVec);
  ok(simDb > simGfx, `Expected simDb (${simDb}) > simGfx (${simGfx})`);
});

test("fuseRankings combines RRF scores, preserves sources, and applies exact and focus boosts", () => {
  const fused = fuseRankings({
    question: "What courses match Database Management?",
    vectorHits: [
      { entity: courseGraphics, score: 0.9, source: "vector" },
      { entity: courseDb, score: 0.85, source: "vector" },
    ],
    fulltextHits: [
      { entity: courseDb, score: 4.2, source: "fulltext" },
      { entity: roleDb, score: 2.1, source: "fulltext" },
    ],
    focusKey: roleDb.key,
  });

  equal(fused[0].entity.key, roleDb.key);
  ok(fused[0].sources.includes("focus"));
  ok(fused[0].sources.includes("fulltext"));

  const dbAnchor = fused.find((item) => item.entity.key === courseDb.key);
  ok(dbAnchor);
  ok(dbAnchor.sources.includes("vector"));
  ok(dbAnchor.sources.includes("fulltext"));
  ok(dbAnchor.score > fused.find((item) => item.entity.key === courseGraphics.key)!.score);
});

test("askGraphRag runs native Neo4j hybrid search, proof expansion (R1/R2/R3), and evidence filtering", async () => {
  const performsEdge: Relation = { key: "PERFORMS:1", from: roleDb.key, to: taskDb.key, type: "PERFORMS", properties: {} };
  const usesDirectEdge: Relation = { key: "USES:1", from: taskDb.key, to: conceptRelDb.key, type: "USES", properties: verifiedUsesProps };
  const usesIndirectEdge: Relation = { key: "USES:2", from: conceptRelDb.key, to: conceptQueryOpt.key, type: "USES", properties: indirectUsesProps };
  const coversVerifiedEdge: Relation = { key: "COVERS:1", from: courseDb.key, to: conceptQueryOpt.key, type: "COVERS", properties: verifiedCoversProps };
  const coversUnreviewedEdge: Relation = { key: "COVERS:2", from: courseGraphics.key, to: conceptQueryOpt.key, type: "COVERS", properties: unreviewedCoversProps };
  const tax1: Relation = { key: "PART_OF:1", from: conceptQueryOpt.key, to: unitDb.key, type: "PART_OF", properties: {} };
  const tax2: Relation = { key: "PART_OF:2", from: unitDb.key, to: areaDb.key, type: "PART_OF", properties: {} };

  const mockQuery: RagQuery = async (cypher, params) => {
    if (cypher === ragQueries.indexStatus) {
      return [
        record({ name: "indusseer_entity_vec", type: "VECTOR", state: "ONLINE" }),
        record({ name: "indusseer_entity_ft", type: "FULLTEXT", state: "ONLINE" }),
      ];
    }
    if (cypher === ragQueries.indexedCount) {
      return [record({ total: 100, indexed: 100 })];
    }
    if (cypher === ragQueries.compatibleCount) return [record({ compatible: 100 })];
    if (cypher === ragQueries.entityNames) return [roleDb, taskDb, conceptRelDb, conceptQueryOpt, courseDb, courseGraphics].map(entity => record(nodeRow(entity)));
    if (cypher === ragQueries.vectorSearch) {
      return [
        record({ ...nodeRow(roleDb), score: 0.91 }),
        record({ ...nodeRow(taskDb), score: 0.82 }),
      ];
    }
    if (cypher === ragQueries.fulltextSearch) {
      return [
        record({ ...nodeRow(roleDb), score: 5.4 }),
        record({ ...nodeRow(courseDb), score: 3.1 }),
      ];
    }
    if (cypher === ragQueries.resolveAnchorRoots && params?.key === taskDb.key) {
      return [record({ key: roleDb.key, kind: "Role" })];
    }
    if (cypher === scope.root) {
      const target = [roleDb, courseDb].find((item) => item.key === params?.key);
      return target ? [record(nodeRow(target))] : [];
    }
    if (cypher === scope.indirect) return [record({ found: true })];
    if (cypher === scope.performs) {
      return [pathRow({ nodes: [roleDb, taskDb], edges: [performsEdge] })];
    }
    if (cypher === scope.roleWork) {
      return [
        pathRow({ nodes: [roleDb, taskDb, conceptRelDb], edges: [performsEdge, usesDirectEdge] }),
        pathRow({ nodes: [roleDb, taskDb, conceptRelDb, conceptQueryOpt], edges: [performsEdge, usesDirectEdge, usesIndirectEdge] }),
      ];
    }
    if (cypher === scope.coversByCourse) {
      return [pathRow({ nodes: [courseDb, conceptQueryOpt], edges: [coversVerifiedEdge] })];
    }
    if (cypher === scope.coversByConcept) {
      return [
        pathRow({ nodes: [courseDb, conceptQueryOpt], edges: [coversVerifiedEdge] }),
        pathRow({ nodes: [courseGraphics, conceptQueryOpt], edges: [coversUnreviewedEdge] }),
      ];
    }
    if (cypher === scope.academicWork) {
      return [pathRow({ nodes: [roleDb, taskDb, conceptRelDb, conceptQueryOpt], edges: [performsEdge, usesDirectEdge, usesIndirectEdge] })];
    }
    if (cypher === scope.unlinkedWork) return [];
    if (cypher === scope.taxonomy) {
      return [pathRow({ nodes: [conceptQueryOpt, unitDb, areaDb], edges: [tax1, tax2] })];
    }
    return [];
  };

  const filteredRes = await askGraphRag(mockQuery, {
    question: "Mata kuliah apa yang relevan untuk Database Architects dan basis data?",
    mode: "filtered",
  });

  equal(filteredRes.language, "id");
  equal(filteredRes.telemetry.indexMode, "neo4j-native");
  equal(filteredRes.recommendedRoot?.key, roleDb.key);
  ok(filteredRes.citations.some((c) => c.target.key === courseDb.key && c.rules.includes("R3")));
  equal(filteredRes.intent, "courses");
  ok(filteredRes.citations.every(c => c.target.kind === "Course"));
  ok(filteredRes.presentation.sections.every(section => section.items.every(item => filteredRes.citations.some(c => c.id === item.citationId))));
  const followup = await askGraphRag(mockQuery, { question: "Terus matkul apa?", contextKey: roleDb.key });
  equal(followup.recommendedRoot?.key, roleDb.key);
  ok(!filteredRes.citations.some((c) => c.target.key === courseGraphics.key), "Inferred course must be excluded in filtered mode");
  ok(!filteredRes.answer.includes("\u2014"), "Answer must not contain em dashes");

  const dbCitation = filteredRes.citations.find((c) => c.target.key === courseDb.key);
  ok(dbCitation);
  ok(dbCitation.evidenceSources.every((src) => src.href.startsWith("https://") || src.href.startsWith("http://")));

  const exploratoryRes = await askGraphRag(mockQuery, {
    question: "Which courses connect to Database Architects?",
    mode: "exploratory",
  });
  equal(exploratoryRes.language, "en");
  ok(exploratoryRes.citations.some((c) => c.target.key === courseGraphics.key));
  ok(!exploratoryRes.answer.includes("\u2014"));
});

test("askGraphRag falls back cleanly to full-graph scan when native indexes are absent", async () => {
  const performsEdge: Relation = { key: "PERFORMS:1", from: roleDb.key, to: taskDb.key, type: "PERFORMS", properties: {} };
  const usesEdge: Relation = { key: "USES:1", from: taskDb.key, to: conceptRelDb.key, type: "USES", properties: verifiedUsesProps };

  const fallbackQuery: RagQuery = async (cypher, params) => {
    if (cypher === ragQueries.indexStatus) return [];
    if (cypher === ragQueries.indexedCount) return [record({ total: 3, indexed: 0 })];
    if (cypher === ragQueries.allEntities) {
      return [
        record(nodeRow(roleDb)),
        record(nodeRow(taskDb)),
        record(nodeRow(courseGraphics)),
      ];
    }
    if (cypher === ragQueries.resolveAnchorRoots && params?.key === taskDb.key) {
      return [record({ key: roleDb.key, kind: "Role" })];
    }
    if (cypher === scope.root && params?.key === roleDb.key) {
      return [record(nodeRow(roleDb))];
    }
    if (cypher === scope.indirect) return [];
    if (cypher === scope.performs) return [pathRow({ nodes: [roleDb, taskDb], edges: [performsEdge] })];
    if (cypher === scope.roleWork) return [pathRow({ nodes: [roleDb, taskDb, conceptRelDb], edges: [performsEdge, usesEdge] })];
    if (cypher === scope.coversByConcept || cypher === scope.taxonomy) return [];
    return [];
  };

  const response = await askGraphRag(fallbackQuery, {
    question: "Database Schema Design tasks",
    mode: "filtered",
  });

  equal(response.telemetry.indexMode, "fallback-scan");
  ok(response.anchors.length > 0);
  ok(response.citations.some((c) => c.target.key === conceptRelDb.key && c.rules.includes("R1")));
  ok(!response.answer.includes("\u2014"));
});

test("grounded synthesis handles zero proofs in filtered mode and avoids em dashes", () => {
  equal(detectLanguage("Mata kuliah apa yang membahas keamanan jaringan?"), "id");
  equal(detectLanguage("What courses cover network security?"), "en");

  const anchorOnly = [{ entity: roleDb, score: 0.04, sources: ["lexical" as const] }];
  const idEmpty = buildGroundedAnswer({
    question: "Mata kuliah basis data?",
    language: "id",
    mode: "filtered",
    anchors: anchorOnly,
    citations: [],
  });
  ok(idEmpty.includes("Evidence-filtered"));
  ok(idEmpty.includes("Database Architects"));
  ok(!idEmpty.includes("\u2014"));

  const enEmpty = buildGroundedAnswer({
    question: "Database courses?",
    language: "en",
    mode: "filtered",
    anchors: anchorOnly,
    citations: [],
  });
  ok(enEmpty.includes("Evidence-filtered"));
  ok(enEmpty.includes("All records"));
  ok(!enEmpty.includes("\u2014"));
});

test("getRagStatus reports index readiness, counts, and default local providers", async () => {
  const prevProvider = process.env.RAG_PROVIDER;
  process.env.RAG_PROVIDER = "local";
  try {
    const statusQuery: RagQuery = async (cypher) => {
      if (cypher === ragQueries.indexStatus) {
        return [
          record({ name: "indusseer_entity_vec", type: "VECTOR", state: "ONLINE" }),
          record({ name: "indusseer_entity_ft", type: "FULLTEXT", state: "POPULATING" }),
        ];
      }
      if (cypher === ragQueries.indexedCount) {
        return [record({ total: 820, indexed: 820 })];
      }
      return [];
    };

    const status = await getRagStatus(statusQuery);
    equal(status.vectorIndexReady, true);
    equal(status.fulltextIndexReady, false);
    equal(status.indexedNodes, 820);
    equal(status.totalNodes, 820);
    equal(status.embeddingProvider, "local");
    equal(status.synthesizerProvider, "local");
    equal(resolveProviders().embeddingProvider, "local");
  } finally {
    if (prevProvider === undefined) delete process.env.RAG_PROVIDER;
    else process.env.RAG_PROVIDER = prevProvider;
  }
});


// This fixture tests traversal and evidence filtering, not the live curriculum.
test("both Data Science and Data Scienctics traverse the same grounded role and produce equivalent R3 citations", async () => {
  const roleDs = makeEntity("Role", "15-2051.00", "Data Scientists");
  const task = makeEntity("TechnicalTask", "T221", "Statistical Modeling");
  const concept = makeEntity("Concept", "C028", "Regression");
  const course = makeEntity("Course", "EF234406", "Machine Learning");
  const performs: Relation = { key: "P", from: roleDs.key, to: task.key, type: "PERFORMS", properties: {} };
  const uses: Relation = { key: "U", from: task.key, to: concept.key, type: "USES", properties: verifiedUsesProps };
  const covers: Relation = { key: "C", from: course.key, to: concept.key, type: "COVERS", properties: verifiedCoversProps };
  const unreviewed: Relation = { key: "C2", from: courseGraphics.key, to: concept.key, type: "COVERS", properties: unreviewedCoversProps };
  const roots: string[] = [];
  const searches: unknown[] = [];
  const query: RagQuery = async (cypher, params) => {
    if (cypher === ragQueries.entityNames) return [roleDs, roleDb, task, concept, course].map(e => record(nodeRow(e)));
    if (cypher === ragQueries.indexStatus) return [{ get: (key: string) => ({ name: "indusseer_entity_ft", type: "FULLTEXT", state: "ONLINE" })[key as "name" | "type" | "state"] }];
    if (cypher === ragQueries.fulltextSearch) { searches.push(params?.luceneQuery); return [record({ ...nodeRow(roleDb), score: 9 })]; }
    if (cypher === ragQueries.allEntities) return [roleDs, roleDb, task, concept, course].map(e => record(nodeRow(e)));
    if (cypher === scope.root) {
      roots.push(String(params?.key));
      return params?.key === roleDs.key ? [record(nodeRow(roleDs))] : [];
    }
    if (cypher === scope.performs) return [pathRow({ nodes: [roleDs, task], edges: [performs] })];
    if (cypher === scope.roleWork) return [pathRow({ nodes: [roleDs, task, concept], edges: [performs, uses] })];
    if (cypher === scope.coversByConcept) return [
      pathRow({ nodes: [course, concept], edges: [covers] }),
      pathRow({ nodes: [courseGraphics, concept], edges: [unreviewed] }),
    ];
    return [];
  };
  const standard = await askGraphRag(query, { question: "Mata kuliah apa yang paling relevan untuk Data Science?" });
  const typo = await askGraphRag(query, { question: "Mata kuliah apa yang paling relevan untuk Data Scienctics?" });
  equal(standard.telemetry.entityResolution.method, "alias");
  equal(typo.telemetry.entityResolution.method, "fuzzy");
  equal(standard.telemetry.entityResolution.search, "Data Scientists");
  equal(typo.telemetry.entityResolution.search, "Data Scientists");
  equal(standard.recommendedRoot?.key, roleDs.key);
  equal(typo.recommendedRoot?.key, roleDs.key);
  equal(roots.join(","), [roleDs.key, roleDs.key].join(","));
  equal(standard.citations.length, 1);
  equal(typo.citations.length, 1);
  equal(standard.citations[0].id, typo.citations[0].id);
  ok(typo.citations[0].rules.includes("R3"));
  ok(typo.presentation.summary.includes("Data Scientists"));
  equal(searches[0], searches[1]);
});
