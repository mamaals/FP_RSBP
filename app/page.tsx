import Link from "next/link";
import { LiveDemo } from "../components/demo";
import { SkyHero } from "../components/hero";
import { SiteFooter } from "../components/site";

const entries = [
  { kind: "role", title: "Professional roles", description: "See the knowledge behind a role’s technical tasks." },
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
          <h2 className="display" id="entries-title">Choose where to start.</h2>
        </div>
        <div className="entry-links">{entries.map((entry) =>
          <Link key={entry.kind} href={`/explore?by=${entry.kind}`} className="entry-link">
            <div><h3>{entry.title}</h3><p>{entry.description}</p></div><span aria-hidden="true">↗</span>
          </Link>)}
        </div>
      </section>
      <section className="method-band" id="example" aria-labelledby="home-method">
        <div className="content method-layout">
          <div><h2 className="display" id="home-method">What connects a role to a course?</h2>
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
