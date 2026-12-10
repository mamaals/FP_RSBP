import { deepEqual, equal, ok } from "node:assert/strict";
import { getCatalog, getExploration, getNeighborhood } from "../lib/retrieval.ts";
import type { Query } from "../lib/retrieval.ts";

export async function verifySnapshot(read: <T>(use: (query: Query) => Promise<T>) => Promise<T>) {
  const catalog = await read(getCatalog);
  deepEqual(catalog.counts, { Role: 29, TechnicalTask: 279, Course: 64, Concept: 357, KnowledgeUnit: 74, KnowledgeArea: 17 });
  equal(catalog.relationships, 1579);

  let demo;
  for (const name of [
    "Web Developers", "Data Scientists", "Database Architects", "Penetration Testers",
    "Computer Network Architects", "Web and Digital Interface Designers", "Robotics Engineers",
  ]) {
    const role = catalog.entities.find((item) => item.kind === "Role" && item.name === name);
    ok(role, `Missing ${name}`);
    const filtered = await read((query) => getExploration(query, role.key, "filtered"));
    const exploratory = await read((query) => getExploration(query, role.key, "exploratory"));
    ok(filtered && exploratory);
    ok(filtered.groups.TechnicalTask?.length);
    ok(exploratory.groups.Concept?.length);
    equal(filtered.indirectAvailable, false);
    ok((filtered.groups.Concept?.length ?? 0) <= exploratory.groups.Concept.length);
    for (const item of filtered.groups.Concept ?? []) {
      for (const proof of item.proofs) {
        deepEqual(proof.rules, ["R1"]);
        equal(proof.edges[1].properties.human_review_complete, false);
        equal(proof.edges[1].properties.concept_name_conflict, false);
      }
    }
    if (name === "Database Architects") {
      const course = filtered.groups.Course?.[0];
      ok(course);
      const directTasks = new Set(filtered.graph.edges.filter((edge) =>
        edge.type === "PERFORMS" && edge.from === role.key,
      ).map((edge) => edge.to));
      equal(directTasks.size, filtered.groups.TechnicalTask.length);
      ok(directTasks.size > 1);
      ok(filtered.graph.nodes.length > course.proofs[0].nodes.length);
      ok(filtered.graph.edges.length > course.proofs[0].edges.length);
      ok(filtered.graph.edges.every((edge) => edge.properties.concept_name_conflict !== true));
      demo = { role, course: course.entity, proof: course.proofs[0] };
    }
  }
  ok(demo);
  const concept = demo.proof.nodes[2];
  const reverse = await read((query) => getExploration(query, demo.course.key, "filtered"));
  ok(reverse?.groups.Role?.some((item) => item.entity.key === demo.role.key && item.proofs.some(
    (proof) => proof.rules.join() === "R1,R3" && proof.nodes.some((node) => node.key === concept.key),
  )));
  const byConcept = await read((query) => getExploration(query, concept.key, "filtered"));
  ok(byConcept?.groups.Role?.some((item) => item.entity.key === demo.role.key));
  const orphan = await read((query) => getExploration(query, "Concept:C111", "exploratory"));
  const unlinked = orphan?.groups.TechnicalTask?.find((item) => item.entity.key === "TechnicalTask:T261");
  ok(unlinked?.proofs.length);
  deepEqual(unlinked.proofs[0].rules, []);
  const neighbors = await read((query) => getNeighborhood(query, demo.role.key, "filtered", 0, ""));
  ok(neighbors.paths.length > 0 && neighbors.paths.every((item) => item.edges[0].type === "PERFORMS"));
  return demo;
}
