import { test } from "node:test";
import { equal, deepEqual, ok } from "node:assert/strict";
import { namedEntities, subjectText, understandQuestion } from "../lib/rag-intent.ts";
import { parseEntitySelection, resolveEntityNames } from "../lib/rag-entity-link.ts";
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


test("entity linking resolves career aliases and typographical errors against actual catalog labels", () => {
  const scientist: Entity = { key: "Role:15-2051.00", id: "15-2051.00", kind: "Role", name: "Data Scientists", properties: {} };
  const course: Entity = { key: "Course:C", id: "C", kind: "Course", name: "Database Management", properties: { name_id: "Manajemen Basis Data" } };
  const catalog = [scientist, role, course, generic, cidr];
  for (const [query, method, expected] of [
    ["Mata kuliah apa yang paling relevan untuk Data Science?", "alias", scientist],
    ["Mata kuliah apa yang paling relevan untuk Data Scienctics?", "fuzzy", scientist],
    ["Mata kuliah apa untuk Data Scientist?", "exact", scientist],
    ["Kuliah buat ilmu data?", "alias", scientist],
    ["Mata kuliah untuk Databse Archtects?", "fuzzy", role],
    ["Konsep apa yang dipelajari di Database Managment?", "fuzzy", course],
    ["Which roles use CIDR?", "exact", cidr],
  ] as const) {
    const resolution = resolveEntityNames(query, catalog, understandQuestion(query));
    equal(resolution.method, method, query);
    deepEqual(resolution.entities.map(e => e.key), [expected.key], query);
  }
  const unknown = "Mata kuliah untuk Data Blargles?";
  equal(resolveEntityNames(unknown, catalog, understandQuestion(unknown)).method, "unresolved");
  const absent = "Mata kuliah apa untuk Data Science?";
  equal(resolveEntityNames(absent, [role], understandQuestion(absent)).method, "unresolved");
});

test("ambiguous typos request clarification rather than traversing arbitrary roots", async () => {
  const first: Entity = { ...generic, key: "Concept:M1", name: "Data Miner" };
  const second: Entity = { ...generic, key: "Concept:M2", name: "Data Mines" };
  const question = "Mata kuliah apa untuk Data Minet?";
  const entities = [first, second];
  const resolved = resolveEntityNames(question, entities, understandQuestion(question));
  equal(resolved.method, "ambiguous");
  equal(resolved.alternatives.length, 2);
  equal(parseEntitySelection('{"key":"fake"}', entities), undefined);
  equal(parseEntitySelection('{"key":null}', entities), null);
  equal(parseEntitySelection(JSON.stringify({ key: first.key }), entities)?.key, first.key);
  const response = await askGraphRag(async cypher => {
    if (cypher === ragQueries.entityNames || cypher === ragQueries.allEntities) return entities.map(e => row(e));
    return [];
  }, { question });
  equal(response.telemetry.entityResolution.method, "ambiguous");
  equal(response.citations.length, 0);
  ok(response.presentation.note?.includes("Data Miner"));
});

test("optional LLM disambiguation is constrained to catalog keys", async t => {
  const envNames = ["RAG_PROVIDER", "RAG_EMBEDDING_PROVIDER", "RAG_SYNTHESIZER_PROVIDER", "GEMINI_API_KEY"] as const;
  const previous = Object.fromEntries(envNames.map(name => [name, process.env[name]]));
  t.after(() => { for (const name of envNames) {
    if (previous[name] === undefined) delete process.env[name];
    else process.env[name] = previous[name];
  } });
  process.env.RAG_PROVIDER = "local";
  process.env.RAG_EMBEDDING_PROVIDER = "local";
  process.env.RAG_SYNTHESIZER_PROVIDER = "gemini";
  process.env.GEMINI_API_KEY = "fixture-key";
  const first: Entity = { ...generic, key: "Concept:M1", name: "Data Miner" };
  const second: Entity = { ...generic, key: "Concept:M2", name: "Data Mines" };
  let answer: string | null = first.key;
  let calls = 0;
  t.mock.method(globalThis, "fetch", async () => {
    calls++;
    return Response.json({ candidates: [{ content: { parts: [{ text: JSON.stringify({ key: answer }) }] } }] });
  });
  const query = async (cypher: string) => {
    if (cypher === ragQueries.entityNames || cypher === ragQueries.allEntities) return [first, second, role].map(e => row(e));
    return [];
  };
  const question = "Mata kuliah apa untuk Data Minet?";
  const valid = await askGraphRag(query, { question });
  equal(valid.telemetry.entityResolution.method, "model");
  equal(valid.telemetry.entityResolution.entities[0]?.key, first.key);
  equal(calls, 1);
  answer = "Concept:INVENTED";
  const invalid = await askGraphRag(query, { question });
  equal(invalid.telemetry.entityResolution.method, "ambiguous");
  equal(invalid.telemetry.entityResolution.entities.length, 0);
  equal(invalid.citations.length, 0);
  answer = null;
  const abstention = await askGraphRag(query, { question });
  equal(abstention.telemetry.entityResolution.method, "ambiguous");
  equal(abstention.citations.length, 0);
  const clear = await askGraphRag(query, { question: "Mata kuliah untuk Databse Archtects?" });
  equal(clear.telemetry.entityResolution.method, "fuzzy");
  equal(calls, 3, "a confident typo match should not trigger an additional LLM call");
});
