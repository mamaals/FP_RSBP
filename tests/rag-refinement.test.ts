import { test } from "node:test";
import { equal, deepEqual, ok } from "node:assert/strict";
import { namedEntities, subjectText, understandQuestion } from "../lib/rag-intent.ts";
import { applyModelExplanations, buildPresentation } from "../lib/rag-answer.ts";
import { askGraphRag } from "../lib/rag.ts";
import { ragQueries } from "../lib/rag-queries.ts";
import type { RagPresentation } from "../lib/rag-types.ts";
import type { Entity } from "../lib/model.ts";

const role: Entity = { key: "Role:R", id: "R", kind: "Role", name: "Database Architects", properties: {} };
const generic: Entity = { key: "Concept:C", id: "C", kind: "Concept", name: "Database", properties: {} };
const cidr: Entity = { key: "Concept:CIDR", id: "CIDR", kind: "Concept", name: "CIDR", properties: {} };
function record(values: Record<string,unknown>) { return { get: (key: string) => values[key] }; }
function row(entity: Entity, extra: Record<string, unknown> = {}) {
  return record({ labels: [entity.kind,"IndusSeerFull"], properties: { graph_key: entity.key, id: entity.id, name: entity.name, ...entity.properties, ...extra } });
}

test("intent separates the requested result type from the subject", () => {
  equal(understandQuestion("Mata kuliah apa untuk Database Architect?").intent,"courses");
  equal(understandQuestion("Konsep apa yang dipelajari di Database Management?").intent,"concepts");
  equal(understandQuestion("Which roles use Query Optimization?").intent,"roles");
  equal(understandQuestion("Gw mau bikin website e-commerce").intent,"project");
  equal(subjectText("Mata kuliah apa yang relevan untuk Database Architect?"),"database architect");
  deepEqual(namedEntities("Mata kuliah apa untuk Database Architect?",[role,generic]).map(e=>e.key),[role.key]);
  deepEqual(namedEntities("Which roles use CIDR?",[role,cidr]).map(e=>e.key),[cidr.key]);
});

test("structured synthesis rejects fabricated, missing, and duplicate citation IDs", () => {
  const base: RagPresentation = { summary:"Grounded", sections:[{heading:"Courses",items:[{citationId:"a",title:"Database Management",explanation:"proof"}]}] };
  equal(applyModelExplanations('{"items":[{"citationId":"fake","explanation":"fake"}]}',base),null);
  equal(applyModelExplanations('{"items":[]}',base),null);
  equal(applyModelExplanations('{"items":[{"citationId":"a","explanation":"one"},{"citationId":"a","explanation":"two"}]}',base),null);
  const result = applyModelExplanations('{"items":[{"citationId":"a","explanation":"Clear explanation"}]}',base);
  equal(result?.sections[0].items[0].title,"Database Management");
  equal(result?.sections[0].items[0].explanation,"Clear explanation");
});

test("no matching lexical signal returns an honest empty response instead of unrelated proof", async () => {
  const result = await askGraphRag(async cypher => {
    if (cypher === ragQueries.entityNames || cypher === ragQueries.allEntities) return [row(role)];
    return [];
  }, { question:"Resep pancake pisang" });
  equal(result.citations.length,0);
  equal(result.presentation.sections.length,0);
  ok(result.presentation.note);
});

test("incompatible vector models with identical dimensions cannot use the native index", async () => {
  let usedVector = false;
  const result = await askGraphRag(async cypher => {
    if (cypher === ragQueries.indexStatus) return [
      record({name:"indusseer_entity_vec",type:"VECTOR",state:"ONLINE"}),
      record({name:"indusseer_entity_ft",type:"FULLTEXT",state:"ONLINE"}),
    ];
    if (cypher === ragQueries.indexedCount) return [record({total:1,indexed:1})];
    if (cypher === ragQueries.compatibleCount) return [record({compatible:0})];
    if (cypher === ragQueries.vectorSearch) { usedVector = true; return []; }
    if (cypher === ragQueries.entityNames || cypher === ragQueries.allEntities) return [row(role,{rag_embedding_provider:"gemini",rag_embedding_model:"other"})];
    return [];
  }, {question:"Database Architects"});
  equal(usedVector,false);
  ok(result.telemetry.fallbackReason?.includes("incompatible"));
});

test("exploratory response distinguishes evidence policy and avoids claiming a verified project", () => {
  const result = buildPresentation({language:"id",mode:"exploratory",intent:"project",citations:[]});
  equal(result.sections.length,0);
  ok(result.summary.includes("Belum ditemukan"));
});
