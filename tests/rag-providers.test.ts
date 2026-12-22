import { equal, rejects, ok } from "node:assert/strict";
import { test } from "node:test";
import { embedText, resolveProviders } from "../lib/embeddings.ts";

test("Gemini synthesis can run with local embeddings independent of the shared provider", () => {
  const env = { RAG_PROVIDER: "gemini", RAG_EMBEDDING_PROVIDER: "local", RAG_SYNTHESIZER_PROVIDER: "gemini", GEMINI_API_KEY: "test-key" };
  const result = resolveProviders(env);
  equal(result.embeddingProvider, "local");
  equal(result.embeddingModel, "local-bilingual-hash-256");
  equal(result.synthesizerProvider, "gemini");
  equal(result.synthesizerModel, "gemini-2.5-flash");
});

test("shared provider still works, with safe local defaults if credentials are unavailable", () => {
  equal(resolveProviders({RAG_PROVIDER:"gemini", GEMINI_API_KEY:"test-key"}).embeddingProvider, "gemini");
  equal(resolveProviders({RAG_PROVIDER:"local", GEMINI_API_KEY:"test-key"}).synthesizerProvider, "local");
  equal(resolveProviders({RAG_PROVIDER:"local", RAG_SYNTHESIZER_PROVIDER:"gemini"}).synthesizerProvider, "local");
});

test("strict indexing surfaces HTTP status without logging provider secrets, while normal retrieval can fall back", async t => {
  const names = ["RAG_PROVIDER", "RAG_EMBEDDING_PROVIDER","RAG_SYNTHESIZER_PROVIDER","GEMINI_API_KEY"] as const;
  const before = Object.fromEntries(names.map(name => [name,process.env[name]]));
  t.after(() => {
    for (const name of names) {
      if (before[name] === undefined) delete process.env[name];
      else process.env[name] = before[name];
    }
  });
  process.env.RAG_PROVIDER="gemini";
  process.env.RAG_EMBEDDING_PROVIDER="gemini";
  process.env.GEMINI_API_KEY="test-secret";
  t.mock.method(globalThis, "fetch", async () => new Response("test-secret", {status:429}));
  await rejects(embedText("Database", {strict:true}), error => {
    ok(error instanceof Error);
    ok(error.message.includes("429"));
    ok(!error.message.includes("test-secret"));
    return true;
  });
  const fallback=await embedText("Database");
  equal(fallback.provider,"local");
  ok(fallback.failureReason?.includes("429"));
  process.env.RAG_EMBEDDING_PROVIDER="local";
  const local=await embedText("Database", {strict:true});
  equal(local.provider,"local");
  equal(local.dimensions,256);
});
