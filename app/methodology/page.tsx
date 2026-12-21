import type { Metadata } from "next";
import Link from "next/link";
import { LiveDemo } from "../../components/demo";
import { SiteFooter, SiteNav } from "../../components/site";
import { rules, sources } from "../../lib/guide.ts";

export const metadata: Metadata = { title: "Methodology | IndusSeer" };

export default function Methodology() {
  return <>
    <a className="skip-link" href="#main">Skip to content</a>
    <SiteNav page="methodology" />
    <main id="main" className="method-page content" tabIndex={-1}>
      <header className="method-intro">
        <p className="section-label">Methodology</p>
        <h1 className="display">Every connection<br /> has a reason.</h1>
        <p>IndusSeer connects O*NET work tasks, the CS2023 knowledge taxonomy, and the ITS Informatics curriculum. The explorer traces stored relationships in Neo4j and applies explicit rules to derive relevance.</p>
        <div className="method-intro-links">
          <Link className="inline-link" href="/explore?by=role">Follow a knowledge path</Link>
          <Link className="inline-link" href="/explore?by=role&panel=rag">Ask Neo4j GraphRAG</Link>
        </div>
      </header>
      <section className="method-section" aria-labelledby="method-example">
        <h2 className="display" id="method-example">An example from the graph</h2>
        <LiveDemo />
      </section>
      <section className="method-section" aria-labelledby="method-graphrag">
        <h2 className="display" id="method-graphrag">Neo4j Hybrid GraphRAG</h2>
        <div className="policy-list">
          <article>
            <h3>1. Native Neo4j vector and full-text retrieval</h3>
            <p>Node embeddings and Lucene full-text indexes live directly inside Neo4j without a separate vector database. Incoming Indonesian or English questions search entity names, Indonesian course titles, task statements, and descriptions in parallel.</p>
          </article>
          <article>
            <h3>2. Reciprocal Rank Fusion (RRF) and proof traversal</h3>
            <p>Vector hits, full-text matches, and any active graph focus node are combined via Reciprocal Rank Fusion into ranked anchor entities. From each anchor, Neo4j traverses stored edges using Rules R1, R2, and R3 in the active evidence mode.</p>
          </article>
          <article>
            <h3>3. Grounded synthesis with clickable proof citations</h3>
            <p>Answers are synthesized strictly from the retrieved proof chains and return verifiable citations with source links and exact graph paths that highlight directly on the interactive canvas.</p>
          </article>
        </div>
      </section>
      <section className="method-section" aria-labelledby="method-rules">
        <h2 className="display" id="method-rules">How relevance is inferred</h2>
        <ol className="policy-list">
          <li><h3>Rule 1 · {rules.R1.name}</h3><code>{rules.R1.formula}</code>
            <p>A role is connected to a concept through a task that it performs and that uses the concept.</p></li>
          <li><h3>Rule 2 · {rules.R2.name}</h3><code>{rules.R2.formula}</code>
            <p>A concept may extend a relevance path if a stored relationship connects it to another concept. The implementation allows up to two distinct concept-to-concept hops. The imported snapshot has zero such links, so Rule 2 is unavailable for that snapshot.</p></li>
          <li><h3>Rule 3 · {rules.R3.name}</h3><code>{rules.R3.formula}</code>
            <p>A course is relevant to a role through a concept that the course covers and the role uses. Exploring in reverse follows the same stored premises and preserves each relationship’s direction.</p></li>
        </ol>
      </section>
      <section className="method-section" aria-labelledby="method-policy">
        <h2 className="display" id="method-policy">Which evidence is included?</h2>
        <div className="policy-list">
          <article><h3>Evidence-filtered</h3>
            <p>Task-to-concept USES requires a PASS, CONTEXTUAL or VERIFIED audit verdict, a technical source URL, successful retrieval, and an explicitly false concept identity conflict flag.</p>
            <p>Concept-to-concept USES requires an explicitly false identity conflict flag, a source URL, a section, and an accepted audit verdict or completed human review.</p>
            <p>COVERS accepts an explicit or close equivalent match, including a concept listed in the course summary. The record must include syllabus evidence, a named source and a page.</p></article>
          <article><h3>All records</h3>
            <p>Includes every imported relationship within the selected subgraph, including partial matches, inferred subtopics and disputed mappings. Inspect each fact for its audit verdict, syllabus coverage and recorded review flags.</p></article>
          <article><h3>How to read a conclusion</h3>
            <p>Audit verdicts, concept identity, syllabus coverage and human review are recorded separately. Relevance describes a path through the dataset. It does not rank career suitability or prescribe a learning order.</p></article>
        </div>
      </section>
      <section id="sources" className="method-section" aria-labelledby="method-sources">
        <h2 className="display" id="method-sources">Sources</h2>
        <ul className="policy-list source-directory">{sources.map((source) =>
          <li key={source.name}><a className="inline-link" href={source.href} target="_blank" rel="noreferrer">{source.name} ↗</a><p>{source.note}</p></li>)}</ul>
      </section>
    </main>
    <SiteFooter />
  </>;
}
