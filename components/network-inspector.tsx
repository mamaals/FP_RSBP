"use client";

import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { AnimatePresence, motion } from "motion/react";
import type { Entity, Exploration, Finding, Kind, Proof, Relation } from "../lib/model.ts";
import { kindNames } from "../lib/model.ts";
import { conclusions } from "../lib/reasoning.ts";
import { rules } from "../lib/guide.ts";
import { reveal, spring } from "../lib/transitions";
import { Evidence, statement } from "./evidence";
import { Icon } from "./icon";

export const findingKinds: Kind[] = ["Role", "TechnicalTask", "Concept", "Course", "KnowledgeUnit", "KnowledgeArea"];
const canExplore = (node: Entity) => node.kind === "Role" || node.kind === "Course" || node.kind === "Concept";

function Disclosure({ title, children }: { title: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const content = <div className="inspector-disclosure-body">{children}</div>;
  return <div className="inspector-disclosure">
    <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}>
      <span>{title}</span><Icon name="chevron" size={16} />
    </button>
    <AnimatePresence initial={false}>
      {open && <motion.div className="inspector-reveal" initial={{ height: 0, opacity: 0 }}
        animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={reveal}>
        {content}
      </motion.div>}
    </AnimatePresence>
  </div>;
}

function FindingList({ data, onPick }: { data: Exploration; onPick: (finding: Finding) => void }) {
  const first = data.root.kind === "Role" ? "Concept" : data.root.kind === "Concept" ? "Role" : "Concept";
  const [kind, setKind] = useState<Kind>(first);
  const findings = data.groups[kind] ?? [];
  return <div className="inspector-findings">
    <label>Result type<select value={kind} onChange={(event) => setKind(event.target.value as Kind)}>
      {findingKinds.filter((item) => item !== data.root.kind).map((item) =>
        <option key={item} value={item}>{kindNames[item]} ({data.groups[item]?.length ?? 0})</option>)}
    </select></label>
    {findings.length ? <ul>
      {findings.map((result) => <li key={result.entity.key}><button type="button" onClick={() => onPick(result)}>
        <span>{result.entity.name}</span><Icon name="arrow" size={15} />
      </button></li>)}
    </ul> : <p className="inspector-empty">No results of this type in the current evidence mode.</p>}
  </div>;
}

export function NetworkInspector({ data, nodes, node, edge, finding, proof, proofNumber, pane, onClose, onExplore,
  onPick, onEdge, onExpand, expanding, moreNeighbors, onProof, isolated, onIsolate }: {
  data: Exploration; nodes: Entity[]; node?: Entity; edge?: Relation; finding?: Finding; proof?: Proof;
  proofNumber: number; pane: "selection" | "results" | null;
  onClose: () => void; onExplore: (node: Entity) => void; onPick: (result: Finding) => void;
  onEdge: (edge: Relation) => void; onExpand: (node: Entity) => void; expanding: boolean;
  moreNeighbors: boolean | undefined; onProof: (index: number) => void; isolated: boolean; onIsolate: () => void;
}) {
  const subject = edge ? statement(edge, nodes) : node?.name ?? finding?.entity.name ?? data.root.name;
  const kind = edge ? "Stored relationship" : node ? kindNames[node.kind] : finding ? kindNames[finding.entity.kind] : kindNames[data.root.kind];
  const description = node && [node.properties.name_id, node.properties.description, node.properties.raw_task]
    .find((value) => typeof value === "string" && value.trim());
  const details = edge ? { edge } : node ? { node } : undefined;
  const subjectKey = edge?.key ?? node?.key ?? finding?.entity.key ?? data.root.key;
  const conclusion = !node && !edge && proof ? conclusions(proof).at(-1)?.replace(/^R\d · /, "") : undefined;
  const close = useRef<HTMLButtonElement>(null);
  useEffect(() => { if (pane) close.current?.focus({ preventScroll: true }); }, [pane]);

  return <AnimatePresence>{pane && <motion.aside className="network-inspector glass-surface" aria-label={pane === "results" ? "Inference results" : "Graph inspector"}
    initial={{ opacity: 0, y: 22 }} animate={{ opacity: 1, y: 0 }}
    exit={{ opacity: 0, y: 12, transition: { duration: .17 } }} transition={{ y: spring, opacity: { duration: .19 } }}
    onKeyDown={(event) => { if (event.key === "Escape") { event.stopPropagation(); onClose(); } }}>
    <div className="inspector-header">
      <span>{pane === "results" ? "Explore results" : kind}</span>
      <button type="button" ref={close} className="graph-control" aria-label="Close inspector" title="Close inspector" onClick={onClose}><Icon name="close" /></button>
    </div>
    <AnimatePresence initial={false} mode="wait">
      {pane === "results" ? <motion.div key="results" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, transition: { duration: .11 } }} transition={reveal} className="inspector-content">
        <h2>Related entities</h2>
        <FindingList data={data} onPick={onPick} />
      </motion.div> : <motion.div key={subjectKey} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, transition: { duration: .11 } }} transition={reveal} className="inspector-content">
        <h2>{subject}</h2>
        {(description || conclusion) && <p className="inspector-summary">{description || conclusion}</p>}
        {node?.kind === "TechnicalTask" && !data.graph.edges.some((item) => item.type === "USES" && item.from === node.key) &&
          <p className="inspector-summary">No concept mapping is shown for this task.</p>}
        <div className="inspector-actions">
          {node && <button type="button" className="network-action" onClick={() => onExpand(node)}
            disabled={expanding || moreNeighbors === false}>
            {expanding ? "Loading neighbors…" : moreNeighbors === false ? "All neighbors loaded" : moreNeighbors ? "Load more neighbors" : "Expand neighbors"}
          </button>}
          {node && canExplore(node) && node.key !== data.root.key && <button type="button" className="text-action" onClick={() => onExplore(node)}>
            Explore {kindNames[node.kind].toLowerCase()} <Icon name="arrow" size={15} />
          </button>}
          {!node && !edge && finding && canExplore(finding.entity) && <button type="button" className="text-action" onClick={() => onExplore(finding.entity)}>
            Explore {kindNames[finding.entity.kind].toLowerCase()} <Icon name="arrow" size={15} />
          </button>}
          {proof && <button type="button" className="text-action" aria-pressed={isolated} onClick={onIsolate}>
            {isolated ? "Show full graph" : "Isolate reasoning path"}
          </button>}
        </div>
        {details && <Disclosure title="Evidence and source records"><Evidence item={details} paths={[{ nodes, edges: [] }]} /></Disclosure>}
        {proof && <Disclosure title="Reasoning path and supporting facts">
          <ol className="inspector-facts">{proof.edges.map((item) => <li key={item.key}>
            <button type="button" className="text-action" onClick={() => onEdge(item)}>{statement(item, proof.nodes)}</button>
            {item.properties.audit_verdict && <small>Audit · {item.properties.audit_verdict}</small>}
            {item.properties.coverage_status && <small>Coverage · {item.properties.coverage_status}</small>}
          </li>)}</ol>
          {(finding?.proofs.length ?? 0) > 1 && <div className="path-pager">
            <button type="button" disabled={proofNumber === 0} onClick={() => onProof(proofNumber - 1)}>Previous</button>
            <span>Path {proofNumber + 1} of {finding?.proofs.length}</span>
            <button type="button" disabled={proofNumber + 1 === finding?.proofs.length} onClick={() => onProof(proofNumber + 1)}>Next</button>
          </div>}
        </Disclosure>}
        {proof?.rules.length ? <Disclosure title="Applied inference rules">
          <ol className="inspector-rules">{proof.rules.map((rule) => <li key={rule}>
            <strong>{rule} · {rules[rule].name}</strong><code>{rules[rule].formula}</code>
          </li>)}</ol>
          {conclusions(proof).map((text) => <p key={text}>{text}</p>)}
        </Disclosure> : null}
        <Disclosure title="Scope and limitations">
          <p>{data.mode === "filtered" ? "Evidence-filtered records" : "All records"} · {data.root.name}</p>
          {!data.indirectAvailable && <p>Indirect inference is unavailable in this dataset. No concept-to-concept USES edges were found.</p>}
          {data.uncoveredTasks > 0 && <p>{data.uncoveredTasks} tasks have no usable concept mapping in this mode.</p>}
          {(data.excluded.uses > 0 || data.excluded.covers > 0) &&
            <p>Excluded records · {data.excluded.uses} USES and {data.excluded.covers} COVERS.</p>}
        </Disclosure>
      </motion.div>}
    </AnimatePresence>
  </motion.aside>}</AnimatePresence>;
}
