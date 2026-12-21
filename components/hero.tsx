"use client";

import Link from "next/link";
import { Icon } from "./icon";
import { SiteNav } from "./site";

export function SkyHero() {
  return <div className="landing-mat">
    <section className="landing-sky" aria-labelledby="hero-title">
      <div className="sky-media" aria-hidden="true">
        <div className="sky-scene">
          <img src="/illustrations/atmosphere.webp" alt="" width={1536} height={1024} fetchPriority="high" />
        </div>
        <div className="sky-foreground">
          <img src="/illustrations/sky-near.webp" alt="" width={1194} height={580} />
        </div>
      </div>
      <SiteNav page="home" />
      <div className="landing-copy">
        <h1 id="hero-title">
          <span className="hero-line"><span>Follow your curiosity.</span></span>
          <span className="hero-line hero-line-echo"><em>Discover what connects.</em></span>
        </h1>
        <p>Trace the concepts and ITS Informatics courses behind professional technical work, backed by cited Neo4j proof paths.</p>
        <div className="landing-actions">
          <Link className="landing-primary" href="/explore?by=role">Open knowledge graph <Icon name="arrow" size={18} /></Link>
          <a className="landing-secondary" href="#example">Inspect a real proof</a>
        </div>
      </div>
    </section>
  </div>;
}
