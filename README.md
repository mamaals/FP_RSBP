# IndusSeer

IndusSeer is a knowledge-based system for exploring how professional roles use concepts taught in the ITS Informatics curriculum. Select a role, course or concept, then inspect the stored facts, applied rules, explanation paths and their sources.

## Run locally

Use Node.js 22.18 or later and the existing Docker Compose setup.

1. Use the Neo4j password already set in the project’s `.env`. For a fresh Docker setup, create `.env` with a `NEO4J_PASSWORD` value before starting the container.
2. Start Neo4j with `docker compose up -d`. The Bolt port is bound to `127.0.0.1:7687`. Neo4j Browser is at [http://localhost:7474](http://localhost:7474).
3. Use `queries.cypher` to check for the `IndusSeerFull` dataset. If the database is empty, import from this directory. The shell prompts for the Neo4j password.

   ```sh
   cypher-shell -a bolt://127.0.0.1:7687 -u neo4j -d neo4j -f import.cypher
   ```

   With the Docker image’s Cypher Shell, use the following commands.

   ```sh
   docker compose cp import.cypher neo4j:/tmp/indusseer-import.cypher
   docker compose exec neo4j cypher-shell -u neo4j -d neo4j -f /tmp/indusseer-import.cypher
   ```

   In Neo4j Browser, run `browser_steps/00_constraint.cypher` first. Then run `browser_import.cypher` as a single query, or the remaining numbered scripts in order if the combined query exceeds the browser’s limit.
4. Copy `.env.example` to `.env.local` and set the same Neo4j password, the local Bolt URI and database user. Then start the application.

   ```sh
   npm install
   npm run dev
   ```

Open [http://localhost:3000](http://localhost:3000) for the landing page, `/explore?by=role` for the workspace, `/explore?by=role&panel=rag` for Neo4j GraphRAG, and `/methodology` for the evidence rules and sources. `npm test` runs the reasoning, retrieval, and GraphRAG unit tests. `npm run test:integration` verifies the sample snapshot over Bolt. Run `npm run typecheck` and `npm run build` before deploying.

## Neo4j Hybrid GraphRAG

IndusSeer implements Hybrid GraphRAG directly inside Neo4j using native Vector Indexes (`indusseer_entity_vec`) and Full-Text Indexes (`indusseer_entity_ft`) without requiring a separate vector database.

1. Index all `:IndusSeerFull` nodes and create the native Neo4j indexes:

   ```sh
   npm run rag:index
   ```

2. By default (`RAG_PROVIDER=local` or when no external API key is set), indexing uses deterministic 256-dimensional bilingual (Indonesian and English) embeddings and grounded synthesis directly from verified Neo4j proof paths (Rules R1 to R3).
3. For the MVP, keep local embeddings and enable Gemini **only for answer synthesis**. Edit your existing `.env` or `.env.local` (do not expose the API key):

   ```dotenv
   RAG_PROVIDER=local
   RAG_EMBEDDING_PROVIDER=local
   RAG_SYNTHESIZER_PROVIDER=gemini
   GEMINI_API_KEY=your_key
   GEMINI_MODEL=gemini-2.5-flash
   ```

   Run `npm run rag:index` with these settings to ensure the stored vectors use the local 256-dimensional model and include provider provenance. No external embedding requests are made in this mode; Gemini is called for explanation synthesis when a proof exists, and optionally for entity disambiguation when local name resolution cannot decide. Exact, alias and confident typo matches do not require a separate LLM call. Other providers can be selected separately with the same two settings. The shared `RAG_PROVIDER` remains supported.

   If you explicitly select external embeddings, indexing uses a smaller concurrent batch by default (`RAG_INDEX_CONCURRENCY=2` can override it). Provider errors report the HTTP status without logging credentials. An embedding failure aborts before writing any embeddings to Neo4j. Reindex only when the embedding provider/model or dataset changes, not when merely switching the synthesizer or updating name resolution.
4. Query `/api/rag` (`GET` for index status, `POST` with `{ question, mode, focusKey?, contextKey? }`) or open **Ask GraphRAG** inside `/explore`. Every citation can highlight its exact graph path; exploratory mode may include unreviewed mappings.

### Refined answer pipeline

- **Understand + link:** `lib/rag-intent.ts` identifies the requested result type (courses, concepts, roles, tasks, project guidance or overview). Before retrieval, `lib/rag-entity-link.ts` checks catalog names, Indonesian names, career aliases, and typo-tolerant Damerau-style edit distance. For example, `Data Science` and `Data Scienctics` resolve to the existing `Data Scientists` role for a course query. The canonical name is used for retrieval and the interpretation is shown in the answer and trace. Search aliases do not create graph facts.
- **Retrieve + reason:** hybrid indexes and the existing rule engine produce evidence-filtered paths. If name resolution is uncertain and an external synthesizer is configured, an LLM can choose an existing key from a bounded candidate list (or abstain) before rule traversal. Ambiguous typo matches without a valid selection prompt for clarification. A query without a meaningful keyword or named-entity match can abstain rather than fabricate unrelated results. The selected graph node is optional, and a follow-up can reuse the last grounded root.
- **Rank:** select the requested kinds, prefer shorter paths and supported findings, deduplicate results and cap the response. This is a heuristic graph relevance order, not a measured industry-priority ranking.
- **Present:** `lib/rag-answer.ts` returns typed sections with a short summary, explanations, citation IDs and caveats. At the answer stage, external LLMs rewrite explanations only; unknown or missing citation IDs trigger a deterministic fallback. The UI uses semantic headings, lists and graph links rather than raw Markdown. Citation validation does not guarantee the factual accuracy of generated prose; inspect the displayed proof and evidence.
- **Embedding safety:** new node embeddings include provider/model provenance. Run `npm run rag:index` once after upgrading or changing providers; older or incompatible indexes are not used for vector similarity. Indexing aborts before writes if a provider fails during embedding. Full-text and compatible local graph scan remain available.

Memory within the current drawer carries the last successful root only, not a full conversation transcript. Project guidance is limited to the available roles, tasks, concepts and courses.

## Demo

| Section | Example from the imported snapshot |
| --- | --- |
| Input | Select **Database Architects** in **Evidence-filtered** mode. Choose **Database Management** under Results. |
| Stored facts | Database Architects **PERFORMS** Data Partitioning. Data Partitioning **USES** Query Optimization. Database Management **COVERS** Query Optimization. |
| Processing | Rule 1 derives concept relevance. Rule 3 joins the concept to the course. The UI groups paths by result and lets you cycle through distinct proofs. |
| Output | Query Optimization is directly relevant to Database Architects. Database Management is relevant to the role through Query Optimization. |
| Evidence | Select the **USES** arrow or premise to inspect PostgreSQL section 5.13.4 and the **CONTEXTUAL** audit verdict. The human-review field is false. The **COVERS** premise shows the ITS syllabus evidence and its **Explicit / close equivalent** status. |
| Reverse exploration | Switch to **Courses**, select **Database Management**, then open **Professional roles**. Select **Database Architects** and inspect its paths. |

The graph starts with the relevant branches for the selected input and evidence mode. For selections with more than 92 nodes, **Show more branches** adds more of the retrieved subgraph. Use **Highlight a result** to trace its proof alongside the other connections, then choose **Isolate path** if you want to inspect that proof on its own. The graph controls support zoom, fit, reset and fullscreen. Select a node to inspect it or load up to 20 matching neighboring relationships at a time. **Visible relationships as text** and Results provide keyboard-accessible alternatives. The URL retains the input type, selection and evidence mode.

## Knowledge representation and inference

Neo4j stores the labeled entities `Role`, `TechnicalTask`, `Concept`, `Course`, `KnowledgeUnit` and `KnowledgeArea`. Each entity also has the `IndusSeerFull` label and a unique `graph_key`. Relationships store source and audit properties. Both the original source row and the normalized properties are retained in the import.

| Rule | Stored premises | Inferred conclusion |
| --- | --- | --- |
| R1 | Role performs a task and that task uses a concept | The concept is directly relevant to the role |
| R2 | A relevant concept uses another concept | The second concept is indirectly relevant to the role |
| R3 | A course covers a directly or indirectly relevant concept | The course is relevant to the role through that concept |

The Next.js route in `app/api/knowledge` validates the request and runs parameterized Cypher in a read transaction. `lib/queries.ts` retrieves candidate paths. `lib/evidence.ts` checks their evidence conditions, and `lib/reasoning.ts` applies the rules and assembles proofs. `components/explorer.tsx` presents input, processing and output. The graph uses Cytoscape.js and displays the original directions of stored relationships. The app never writes inferred edges back to Neo4j. Reverse exploration reuses the same rule premises and can show stored tasks without a linked role.

R2 supports up to two distinct concept-to-concept hops per proof. Paths with a repeated concept are rejected. This snapshot contains zero concept-to-concept `USES` edges, so R2 is unavailable with the imported data.

## Evidence policy

| Mode | Task and concept evidence | Course evidence |
| --- | --- | --- |
| Evidence-filtered | Task-to-concept `USES` requires a `PASS`, `CONTEXTUAL` or `VERIFIED` audit verdict, a technical source URL, a successful retrieval record and an explicit false identity-conflict flag. Future concept-to-concept links require an explicit false conflict flag, a source URL, a section and an accepted verdict or completed human review. | `COVERS` requires an explicit or close equivalent syllabus match with syllabus evidence, a named source and a page. |
| All records | Includes every imported relationship within the selected subgraph. The inspector displays audit verdict, evidence status, source and review flags where present. | Includes inferred subtopics and partial matches with their coverage status and syllabus metadata. |

`CONTEXTUAL`, `PASS` and `VERIFIED` are dataset audit verdicts. Human review is recorded separately. All 373 imported task-to-concept relationships have false human-review flags in this snapshot.

The [source spreadsheet](https://docs.google.com/spreadsheets/d/1gZbUiBg7XFWWbTslxN6F6Y-8eiAqTTVxvAv9RZ23eto/edit?gid=285672329) was exported from the 2026-12-10 snapshot. O*NET supplies task metadata, CS2023 supplies the taxonomy, and the [ITS Module Handbook](https://www.its.ac.id/informatika/en/academic/study-program/bachelor-degree/curriculum-handbook-and-syllabus-for-undergraduate-study-program/) supplies syllabus evidence. See `report.json` and `data/reconciliation.csv` for import counts and identity decisions. The import uses `MERGE` and can be repeated for this snapshot. Rows removed in a later snapshot need an explicit migration.

## Deploy to Vercel

Provision or select a reachable Neo4j production database, such as an authorized AuraDB instance. With AuraDB, use the encrypted `neo4j+s://…` connection URI and import with a compatible Cypher Shell.

```sh
cypher-shell -a 'neo4j+s://YOUR_INSTANCE.databases.neo4j.io' -u neo4j -d neo4j -f import.cypher
```

Link the Vercel project from this directory using the [Vercel CLI](https://vercel.com/docs/projects/deploy-from-cli). Set `NEO4J_URI`, `NEO4J_USERNAME`, `NEO4J_PASSWORD`, and `NEO4J_DATABASE` in the project’s server-side Production environment. Set Preview variables as well if you are using a preview deployment.

```sh
vercel link
vercel deploy
vercel deploy --prod
```

Before promoting the deployment, verify that `/api/knowledge?action=catalog` returns 29 roles, 64 courses, 357 concepts and 1,579 relationships for this snapshot. Then open the example above in the deployed UI and confirm that both evidence modes and the reverse lookup work. Local Compose remains bound to the laptop loopback interface.

## Verification in this workspace

See the [Anti-Slop Delivery Gate](ANTI-SLOP-DELIVERY-GATE.md) for the rendered browser checks, embedded Neo4j verification, and deployment blockers.

