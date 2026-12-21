"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { example, rules } from "../lib/guide.ts";
import type { Exploration, Proof } from "../lib/model.ts";
import { conclusions } from "../lib/reasoning.ts";
import { sourceLinks, statement } from "./evidence";

export function LiveDemo() {
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<{ proof: Proof | null; failed?: boolean }>();
  useEffect(() => {
    const abort = new AbortController();
    fetch(`/api/knowledge?action=explore&key=${encodeURIComponent(example.role)}&mode=filtered`, { signal: abort.signal })
      .then(async (response) => {
        if (response.status === 404) return null;
        if (!response.ok) throw new Error("Unavailable");
        const data: Exploration = await response.json();
        return data.groups.Course?.find((entry) => entry.entity.key === example.course)?.proofs.find(
          (proof) => [example.task, example.concept].every((key) => proof.nodes.some((node) => node.key === key)),
        ) ?? null;
      })
      .then((proof) => { if (!abort.signal.aborted) setState({ proof }); })
      .catch(() => { if (!abort.signal.aborted) setState({ proof: null, failed: true }); });
    return () => abort.abort();
  }, [attempt]);

  const proof = state?.proof;
  return <div className="live-demo specimen-sheet paper-surface">
    <p className="specimen-tag">Neo4j live proof trace</p>
    {!state && <p role="status">Loading the example from Neo4j...</p>}
    {state?.failed && <div role="alert">
      <p>The example could not be loaded from Neo4j.</p>
      <button className="secondary" type="button" onClick={() => { setState(undefined); setAttempt(attempt + 1); }}>Retry</button>
    </div>}
    {state && !state.proof && !state.failed && <p role="status">This path is unavailable in the current dataset.</p>}
    {proof && <ol className="demo-steps">
      <li><h3>Input</h3><p>{proof.nodes[0].name} <span className="muted">· Evidence-filtered</span></p></li>
      <li><h3>Stored facts</h3><ul className="demo-facts">{proof.edges.map((edge) =>
        <li key={edge.key}>{statement(edge, proof.nodes)}</li>)}</ul></li>
      <li><h3>Rules and conclusion</h3>
        <p>{proof.rules.map((rule) => `Rule ${rule.slice(1)} · ${rules[rule].name}`).join(" / ")}</p>
        <p>{conclusions(proof).at(-1)?.replace(/^R\d · /, "")}</p>
        {proof.edges.flatMap((edge) => sourceLinks(edge, proof.nodes)).map(({ href, label }) =>
          <a className="inline-link" key={href} href={href} target="_blank" rel="noreferrer">{label}</a>)}
      </li>
    </ol>}
    <Link className="inline-link demo-open" href={`/explore?by=role&id=${encodeURIComponent(example.role)}`}>Open Database Architects in the explorer</Link>
  </div>;
}
