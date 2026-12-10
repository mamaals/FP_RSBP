import { test } from "node:test";
import { deepEqual, equal, ok } from "node:assert/strict";
import { evidenceUrl, passesEvidence } from "../lib/evidence.ts";
import type { Entity, FactPath, Kind, Properties, Relation } from "../lib/model.ts";
import { getExploration, getNeighborhood } from "../lib/retrieval.ts";
import type { Query } from "../lib/retrieval.ts";
import { conclusions, reason } from "../lib/reasoning.ts";
import type { Facts } from "../lib/reasoning.ts";
import { scope } from "../lib/queries.ts";
import { graphWindow, mergeGraph } from "../lib/subgraph.ts";

const entity = (kind: Kind, id: string): Entity => ({
  kind, id, key: `${kind}:${id}`, name: id, properties: {},
});
const role = entity("Role", "Database role");
const task = entity("TechnicalTask", "Index maintenance");
const unmapped = entity("TechnicalTask", "Unmapped task");
const first = entity("Concept", "Index");
const second = entity("Concept", "Hash function");
const course = entity("Course", "Data Structures");
const unit = entity("KnowledgeUnit", "Search");
const area = entity("KnowledgeArea", "Algorithms");

const technical: Properties = {
  audit_verdict: "CONTEXTUAL",
  evidence_url: "https://example.org/evidence",
  source_retrieval: "Page retrieved; semantic review still contextual",
  section: "Hashing",
  concept_name_conflict: false,
  human_review_complete: false,
};
const syllabus: Properties = {
  source_name: "ITS Module Handbook",
  source_page: "21",
  syllabus_evidence: "Hash functions",
  coverage_status: "Explicit / close equivalent",
  is_reviewed: false,
};

function link(from: Entity, type: Relation["type"], to: Entity, properties: Properties = {}, key = type as string) {
  return { from: from.key, to: to.key, type, properties, key };
}
function fact(nodes: Entity[], edges: Relation[]): FactPath {
  return { nodes, edges };
}
const performs = link(role, "PERFORMS", task);
const uses = link(task, "USES", first, technical);
const dependency = link(first, "USES", second, technical, "USES:dependency");
const covers = link(course, "COVERS", second, syllabus);
const taxonomyFirst = link(second, "PART_OF", unit, {}, "PART_OF:concept");
const taxonomyLast = link(unit, "PART_OF", area, {}, "PART_OF:unit");

const facts: Facts = {
  performs: [fact([role, task], [performs]), fact([role, unmapped], [link(role, "PERFORMS", unmapped, {}, "PERFORMS:2")])],
  work: [fact([role, task, first], [performs, uses]), fact([role, task, first, second], [performs, uses, dependency])],
  covers: [fact([course, second], [covers])],
  taxonomy: [fact([second, unit, area], [taxonomyFirst, taxonomyLast])],
  indirectAvailable: true,
};

test("deduplicates findings, preserves distinct justifications, and applies R1, R2 and R3", () => {
  const secondEvidence = { ...dependency, key: "USES:second source" };
  const result = reason(role, {
    ...facts,
    work: [...facts.work, facts.work[1], fact([role, task, first, second], [performs, uses, secondEvidence])],
  }, "filtered");
  deepEqual(result.groups.Concept?.find((item) => item.entity.key === first.key)?.proofs[0].rules, ["R1"]);
  const courseFinding = result.groups.Course?.[0];
  ok(courseFinding);
  equal(courseFinding.proofs.length, 2);
  deepEqual(courseFinding.proofs[0].rules, ["R1", "R2", "R3"]);
  deepEqual(courseFinding.proofs[0].edges.map((edge) => edge.type), ["PERFORMS", "USES", "USES", "COVERS"]);
  ok(conclusions(courseFinding.proofs[0])[2].includes("through Hash function"));
  equal(result.groups.KnowledgeArea?.[0].entity.key, area.key);
  equal(result.uncoveredTasks, 1);
});

test("reverse course and concept exploration uses the same proof with original edge direction", () => {
  const courseResult = reason(course, facts, "filtered");
  const reverse = courseResult.groups.Role?.[0].proofs[0];
  ok(reverse);
  equal(reverse.edges.at(-1)?.from, course.key);
  equal(reverse.edges.at(-1)?.to, second.key);
  deepEqual(reverse.rules, ["R1", "R2", "R3"]);
  equal(courseResult.groups.Concept?.[0].entity.key, second.key);
  const conceptResult = reason(first, { ...facts, work: [facts.work[0]], covers: [] }, "filtered");
  deepEqual(conceptResult.groups.Role?.[0].proofs[0].rules, ["R1"]);
});

test("rejects conflicts, missing provenance and inferred syllabus matches only in filtered mode", () => {
  const conflict = { ...uses, properties: { ...technical, concept_name_conflict: true, audit_verdict: "VERIFIED" } };
  const noSource = { ...uses, properties: { ...technical, source_retrieval: "Retrieval failed in this session" } };
  const inferred = { ...covers, properties: { ...syllabus, coverage_status: "Inferred subtopic" } };
  for (const edge of [conflict, noSource, inferred]) {
    equal(passesEvidence(edge, "filtered"), false);
    equal(passesEvidence(edge, "exploratory"), true);
  }
  equal(evidenceUrl("javascript:alert(1)"), undefined);
  equal(passesEvidence(uses, "filtered"), true);
  equal(uses.properties.human_review_complete, false);
  const noCourse = reason(role, { ...facts, covers: [fact([course, second], [inferred])] }, "filtered");
  equal(noCourse.groups.Course, undefined);
  equal(noCourse.excluded.covers, 1);
});

test("exploration graph retains unrelated stored branches when a single proof is highlighted", () => {
  const result = reason(role, facts, "filtered");
  const highlight = result.groups.Course?.[0].proofs[0];
  ok(highlight);
  ok(result.graph.nodes.some((node) => node.key === unmapped.key));
  ok(!highlight.nodes.some((node) => node.key === unmapped.key));
  ok(result.graph.edges.some((edge) => edge.from === role.key && edge.to === unmapped.key));
  const nearby = graphWindow(result.graph, role, 3);
  equal(nearby.nodes.length, 3);
  equal(nearby.edges.length, 2);
  const overlay = mergeGraph(nearby, highlight);
  ok(overlay.nodes.some((node) => node.key === unmapped.key));
  equal(overlay.edges.length, new Set(overlay.edges.map((edge) => edge.key)).size);
  const reverse = reason(course, facts, "filtered");
  ok(reverse.graph.edges.some((edge) => edge.from === course.key && edge.to === second.key));
});

function record(values: Record<string, unknown>) {
  return { get: (key: string) => values[key] };
}
function nodeRow(item: Entity) {
  return { labels: ["IndusSeerFull", item.kind], properties: { graph_key: item.key, id: item.id, name: item.name } };
}
function pathRow(value: FactPath) {
  return record({ path: {
    nodes: value.nodes.map(nodeRow),
    edges: value.edges.map((edge) => ({
      ...edge, elementId: edge.key, properties: { ...edge.properties, record_key: edge.key, raw_sample: "audit only" },
    })),
  } });
}

test("retrieval scopes the role by key, keeps unmapped tasks and exposes absent R2", async () => {
  const query: Query = async (cypher, parameters) => {
    if (cypher === scope.root || cypher === scope.performs || cypher === scope.roleWork) {
      deepEqual(parameters, { key: role.key });
    }
    if (cypher === scope.root) return [record(nodeRow(role))];
    if (cypher === scope.performs) return facts.performs.map(pathRow);
    if (cypher === scope.roleWork) return [pathRow(facts.work[0])];
    if (cypher === scope.indirect) return [];
    deepEqual(parameters, { keys: [first.key] });
    return [];
  };
  const result = await getExploration(query, role.key, "filtered");
  ok(result);
  equal(result.indirectAvailable, false);
  equal(result.uncoveredTasks, 1);
  equal(result.groups.Concept?.[0].proofs[0].edges[1].properties.raw_sample, undefined);
});

test("neighborhood filters before paginating and preserves facts pointing toward the selected root", async () => {
  const unreviewed = { ...covers, properties: { ...syllabus, coverage_status: "Inferred subtopic" } };
  const rejected = Array.from({ length: 24 }, (_, index) =>
    pathRow(fact([second, course], [{ ...unreviewed, key: `COVERS:unreviewed-${index}` }])));
  const query: Query = async (cypher, parameters) => {
    equal(cypher, scope.neighborhood);
    deepEqual(parameters, { key: second.key });
    return [...rejected, pathRow(fact([second, course], [covers]))];
  };
  const filtered = await getNeighborhood(query, second.key, "filtered", 0, "COVERS");
  equal(filtered.paths.length, 1);
  equal(filtered.paths[0].edges[0].to, second.key);
  equal(filtered.hasMore, false);
  const exploratory = await getNeighborhood(query, second.key, "exploratory", 20, "COVERS");
  equal(exploratory.paths.length, 5);
});
