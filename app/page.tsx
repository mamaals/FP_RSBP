import Link from "next/link";
import { LiveDemo } from "../components/demo";
import { SkyHero } from "../components/hero";
import { Icon } from "../components/icon";
import { LandingRagLauncher } from "../components/rag-panel";
import { SiteFooter } from "../components/site";

const entries = [
  { kind: "role", title: "Professional roles", description: "See the knowledge behind a role's technical tasks." },
  { kind: "course", title: "ITS courses", description: "Find where the concepts taught in a course are used." },
  { kind: "concept", title: "Concepts", description: "Trace a concept across tasks, roles, and courses." },
];

export default function Home() {
  return <>
    <a className="skip-link" href="#main">Skip to content</a>
    <main id="main" tabIndex={-1}>
      <SkyHero />
      <section className="entry-section content" aria-labelledby="entries-title">
        <div className="entry-intro">
          <p className="section-label">Knowledge directory</p>
          <h2 className="display" id="entries-title">Choose where to start.</h2>
          <p className="entry-note">Open any role, course, or CS2023 concept in the Neo4j graph explorer.</p>
        </div>
        <div className="entry-links">{entries.map((entry) =>
          <Link key={entry.kind} href={`/explore?by=${entry.kind}`} className="entry-link">
            <div><h3>{entry.title}</h3><p>{entry.description}</p></div>
            <span className="entry-arrow" aria-hidden="true"><Icon name="arrow" size={18} /></span>
          </Link>)}
        </div>
      </section>

      <section className="rag-band" id="ask-graph" aria-labelledby="home-rag">
        <div className="content rag-band-layout">
          <div className="rag-band-intro">
            <p className="section-label">Neo4j Hybrid GraphRAG</p>
            <h2 className="display" id="home-rag">Ask the knowledge graph.</h2>
            <p>Query O*NET roles, CS2023 concepts, and ITS Informatics courses in Indonesian or English, backed by cited proof paths.</p>
            <figure className="specimen-plate">
              <img src="/illustrations/sky-aerial.webp" alt="Aerial atmospheric cloud study framing the IndusSeer archive" width={1536} height={1024} />
              <figcaption>Plate II · Hybrid vector similarity, full-text matching, and rule-based proof chains inside Neo4j.</figcaption>
            </figure>
          </div>
          <LandingRagLauncher />
        </div>
      </section>

      <section className="method-band" id="example" aria-labelledby="home-method">
        <div className="content method-layout">
          <div>
            <p className="section-label">Provenance and rules</p>
            <h2 className="display" id="home-method">What connects a role to a course?</h2>
            <p>Follow the stored facts from a professional task to a course, then inspect the rule and evidence behind the connection.</p>
            <Link href="/methodology" className="inline-link">Read the methodology</Link>
          </div>
          <LiveDemo />
        </div>
      </section>
    </main>
    <SiteFooter />
  </>;
}
