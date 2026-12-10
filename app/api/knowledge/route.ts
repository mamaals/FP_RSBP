import { readGraph } from "../../../lib/db.ts";
import { getCatalog, getExploration, getNeighborhood } from "../../../lib/retrieval.ts";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const entityKey = /^(Role|Course|Concept|TechnicalTask|KnowledgeUnit|KnowledgeArea):[-\w.]{1,100}$/;

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const action = params.get("action") ?? "catalog";
  const key = params.get("key") ?? "";
  const mode = params.get("mode") ?? "filtered";
  const offset = params.get("offset") ?? "0";
  const search = params.get("q")?.trim() ?? "";
  if (!["catalog", "explore", "neighbors"].includes(action) ||
      (action !== "catalog" && !entityKey.test(key)) ||
      (mode !== "filtered" && mode !== "exploratory") ||
      !/^\d{1,4}$/.test(offset) || search.length > 80) {
    return Response.json({ error: "Invalid exploration parameters." }, { status: 400 });
  }
  try {
    if (action === "catalog") return Response.json(await readGraph(getCatalog));
    if (action === "neighbors") {
      return Response.json(await readGraph((query) => getNeighborhood(query, key, mode, Number(offset), search)));
    }
    const result = await readGraph((query) => getExploration(query, key, mode));
    return result
      ? Response.json(result)
      : Response.json({ error: "That role, course or concept was not found." }, { status: 404 });
  } catch (error) {
    // The driver error may contain internal host information. Keep it out of the response.
    console.error("IndusSeer Neo4j request failed", error instanceof Error ? error.name : "UnknownError");
    return Response.json({ error: "Unable to read the Neo4j knowledge graph. Check the database connection and retry." },
      { status: 503 });
  }
}
