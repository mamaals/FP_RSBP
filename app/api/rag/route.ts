import { readGraph } from "../../../lib/db.ts";
import type { Mode } from "../../../lib/model.ts";
import { askGraphRag, getRagStatus } from "../../../lib/rag.ts";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const entityKeyPattern = /^(Role|Course|Concept|TechnicalTask|KnowledgeUnit|KnowledgeArea):[-\w.]{1,100}$/;

export async function GET() {
  try {
    const status = await readGraph(getRagStatus);
    return Response.json(status);
  } catch (error) {
    console.error("IndusSeer GraphRAG status failed", error instanceof Error ? error.name : "UnknownError");
    return Response.json(
      { error: "Unable to read GraphRAG status from Neo4j. Check the database connection and retry." },
      { status: 503 },
    );
  }
}

export async function POST(request: Request) {
  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return Response.json({ error: "Invalid JSON request body." }, { status: 400 });
  }

  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return Response.json({ error: "Request body must be a JSON object." }, { status: 400 });
  }

  const record = payload as Record<string, unknown>;
  const rawQuestion = record.question;
  if (typeof rawQuestion !== "string") {
    return Response.json({ error: "Question must be a string." }, { status: 400 });
  }
  const question = rawQuestion.trim();
  if (question.length < 2 || question.length > 400) {
    return Response.json({ error: "Question must be between 2 and 400 characters." }, { status: 400 });
  }

  let mode: Mode = "filtered";
  if (record.mode !== undefined) {
    if (record.mode !== "filtered" && record.mode !== "exploratory") {
      return Response.json({ error: "Mode must be 'filtered' or 'exploratory'." }, { status: 400 });
    }
    mode = record.mode;
  }

  let focusKey: string | undefined;
  if (record.focusKey !== undefined && record.focusKey !== null && record.focusKey !== "") {
    if (typeof record.focusKey !== "string" || !entityKeyPattern.test(record.focusKey)) {
      return Response.json({ error: "Invalid focusKey parameter." }, { status: 400 });
    }
    focusKey = record.focusKey;
  }

  let contextKey: string | undefined;
  if (record.contextKey !== undefined && record.contextKey !== null) {
    if (typeof record.contextKey !== "string" || !entityKeyPattern.test(record.contextKey)) {
      return Response.json({ error: "Invalid contextKey parameter." }, { status: 400 });
    }
    contextKey = record.contextKey;
  }

  try {
    const result = await askGraphRag((cypher, params) => readGraph(query => query(cypher, params)), { question, mode, focusKey, contextKey });
    return Response.json(result);
  } catch (error) {
    console.error("IndusSeer GraphRAG query failed", error instanceof Error ? error.name : "UnknownError");
    return Response.json(
      { error: "Unable to query the Neo4j knowledge graph. Check the database connection and retry." },
      { status: 503 },
    );
  }
}

