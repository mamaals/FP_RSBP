"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import type { Catalog, Entity, Exploration, FactPath, Finding, InputKind, Mode, Relation } from "../lib/model.ts";
import { kinds, kindNames } from "../lib/model.ts";
import type { RagCitation } from "../lib/rag-types.ts";
import { example, modeDescriptions } from "../lib/guide.ts";
import { graphWindow, mergeGraph } from "../lib/subgraph.ts";
import { reveal } from "../lib/transitions";
import { CatalogSearch, catalogTypes } from "./catalog-search";
import { statement } from "./evidence";
import { GraphControl, KnowledgeGraph } from "./graph";
import type { Selection } from "./graph";
import { Icon } from "./icon";
import { NetworkInspector } from "./network-inspector";
import { RagPanel } from "./rag-panel";
import { SiteNav } from "./site";

type Location = { kind: InputKind; key: string; mode: Mode; panel: "rag" | null; ask: string };
const defaultLocation: Location = { kind: "Role", key: "", mode: "filtered", panel: null, ask: "" };
const pageSize = 72;
const demoHref = `/explore?by=role&id=${encodeURIComponent(example.role)}`;

function readLocation(): Location {
  const params = new URLSearchParams(window.location.search);
  const key = params.get("id") ?? "";
  const inferred = (Object.keys(catalogTypes) as InputKind[]).find((item) => key.startsWith(`${item}:`));
  const kind =
    (Object.keys(catalogTypes) as InputKind[]).find((item) => item.toLowerCase() === params.get("by")) ??
    inferred ??
    "Role";
  const ask = params.get("ask")?.trim() ?? "";
  const panel = params.get("panel") === "rag" || Boolean(ask) ? "rag" : null;
  return {
    kind,
    key: key.startsWith(`${kind}:`) ? key : "",
    mode: params.get("mode") === "exploratory" ? "exploratory" : "filtered",
    panel,
    ask,
  };
}

async function get<T>(params: Record<string, string>, signal?: AbortSignal): Promise<T> {
  const response = await fetch(`/api/knowledge?${new URLSearchParams(params)}`, { signal });
  if (!response.ok) {
    const data = await response.json().catch(() => null);
    throw new Error(data?.error ?? "The knowledge graph could not load.");
  }
  return response.json() as Promise<T>;
}

export function Explorer() {
  const [location, setLocation] = useState<Location>(defaultLocation);
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [catalogError, setCatalogError] = useState("");
  const [result, setResult] = useState<{ id: string; data?: Exploration; error?: string }>();
  const [retry, setRetry] = useState(0);
  const [focusEntity, setFocusEntity] = useState<Entity | undefined>(undefined);
  const [pendingCitation, setPendingCitation] = useState<{ citation: RagCitation; nonce: number } | null>(null);
  const latestData = useRef<Exploration>(undefined);
  const ragReturnFocus = useRef<HTMLElement | null>(null);
  const emptyRagButton = useRef<HTMLButtonElement>(null);
  const { kind, key, mode, panel, ask } = location;
  const request = `${key}/${mode}/${retry}`;
  const pending = Boolean(key && request !== result?.id);
  const resultError = request === result?.id ? result.error : undefined;
  const data = key ? result?.data ?? latestData.current : undefined;
  const ragOpen = panel === "rag";

  useEffect(() => {
    const restore = () => setLocation(readLocation());
    restore();
    window.addEventListener("popstate", restore);
    return () => window.removeEventListener("popstate", restore);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    get<Catalog>({ action: "catalog" }, controller.signal)
      .then((data) => { if (!controller.signal.aborted) { setCatalog(data); setCatalogError(""); } })
      .catch((error: Error) => { if (!controller.signal.aborted) setCatalogError(error.message); });
    return () => controller.abort();
  }, [retry]);

  useEffect(() => {
    if (!key) {
      setFocusEntity(undefined);
      return;
    }
    const controller = new AbortController();
    get<Exploration>({ action: "explore", key, mode }, controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) {
          latestData.current = data;
          setResult({ id: request, data });
        }
      }).catch((error: Error) => {
        if (!controller.signal.aborted) setResult({ id: request, error: error.message });
      });
    return () => controller.abort();
  }, [key, mode, request]);

  const navigate = useCallback((next: Location) => {
    const search = new URLSearchParams({ by: next.kind.toLowerCase() });
    if (next.key) search.set("id", next.key);
    if (next.mode === "exploratory") search.set("mode", next.mode);
    if (next.panel === "rag") search.set("panel", "rag");
    if (next.panel === "rag" && next.ask) search.set("ask", next.ask);
    if (`?${search}` !== window.location.search) window.history.pushState(null, "", `?${search}`);
    setLocation(next);
  }, []);

  function choose(entity: Entity) {
    navigate({ kind: entity.kind as InputKind, key: entity.key, mode, panel: null, ask: "" });
  }

  function openRag(trigger?: HTMLElement | null) {
    if (trigger) ragReturnFocus.current = trigger;
    else if (document.activeElement instanceof HTMLElement && document.activeElement !== document.body) {
      ragReturnFocus.current = document.activeElement;
    }
    navigate({ ...location, panel: "rag" });
  }

  const closeRag = useCallback(() => {
    navigate({ ...location, panel: null, ask: "" });
    const target = ragReturnFocus.current?.isConnected ? ragReturnFocus.current : emptyRagButton.current;
    requestAnimationFrame(() => target?.focus());
  }, [location, navigate]);

  const closeRagOnly = useCallback(() => {
    if (location.panel !== "rag") return;
    navigate({ ...location, panel: null, ask: "" });
  }, [location, navigate]);

  function focusCitation(citation: RagCitation) {
    setPendingCitation({ citation, nonce: Date.now() });
    if (location.key !== citation.rootKey || location.kind !== citation.rootKind) {
      navigate({
        kind: citation.rootKind,
        key: citation.rootKey,
        mode,
        panel: "rag",
        ask: location.ask,
      });
    }
  }

  const consumedCitation = useCallback(() => {
    setPendingCitation(null);
  }, []);

  return <>
    <a href="#main" className="skip-link">Skip to graph workspace</a>
    <SiteNav page="explore" ragActive={ragOpen} />
    <main className="network-workspace" id="main" tabIndex={-1} data-rag={ragOpen ? "true" : undefined}>
      <div className="workspace-entry">
        <CatalogSearch key={kind} catalog={catalog} category={kind} choose={choose} />
        <AnimatePresence initial={false} mode="wait">
          {data && <motion.div className="root-caption" key={data.root.key}
            initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={reveal}>
            <p>{kindNames[data.root.kind]}</p><h1>{data.root.name}</h1>
          </motion.div>}
        </AnimatePresence>
      </div>
      {data && (
        <Workspace
          data={data}
          loading={pending}
          onExplore={choose}
          onMode={(value) => navigate({ ...location, mode: value })}
          ragOpen={ragOpen}
          onOpenRag={openRag}
          onCloseRag={closeRagOnly}
          onFocusEntityChange={setFocusEntity}
          pendingCitation={pendingCitation}
          onConsumedCitation={consumedCitation}
        />
      )}
      {!data && !pending && !resultError && <>
        <section className="network-entry-empty">
          <h1>Find a starting point</h1>
          <p>Search for a role, an ITS course, or a concept, or ask GraphRAG directly.</p>
          <div className="empty-actions">
            <a className="text-action" href={demoHref} onClick={(event) => {
              if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
              event.preventDefault(); navigate({ kind: "Role", key: example.role, mode, panel: null, ask: "" });
            }}>Open Database Architects <Icon name="arrow" size={16} /></a>
            <button type="button" className="rag-trigger" ref={emptyRagButton} aria-expanded={ragOpen}
              onClick={() => ragOpen ? closeRag() : openRag(emptyRagButton.current)}>
              <Icon name="message" size={17} /> Ask GraphRAG
            </button>
          </div>
        </section>
      </>}
      {pending && <p className="workspace-notice" role="status">Loading graph...</p>}
      {(catalogError || resultError) && <div className="workspace-notice paper-surface" role="alert">
        <span>{resultError ?? catalogError}</span>
        <button type="button" className="text-action" onClick={() => setRetry((value) => value + 1)}>Retry</button>
      </div>}
      <RagPanel
        open={ragOpen}
        mode={mode}
        onMode={(value) => navigate({ ...location, mode: value })}
        focusEntity={focusEntity}
        initialQuestion={ask}
        onFocusCitation={focusCitation}
        onExploreEntity={choose}
        onClose={closeRag}
      />
    </main>
  </>;
}

type Page = { offset: number; more: boolean };
type Interaction = {
  key: string; node?: Entity; edge?: Relation; finding?: Finding; proofNumber: number;
  pane: "selection" | "results" | null; isolated: boolean; limit: number;
  extra: FactPath[]; pages: Record<string, Page>;
};

function initial(key: string): Interaction {
  return { key, proofNumber: 0, pane: null, isolated: false, limit: pageSize, extra: [], pages: {} };
}

function Workspace({
  data,
  loading,
  onExplore,
  onMode,
  ragOpen,
  onOpenRag,
  onCloseRag,
  onFocusEntityChange,
  pendingCitation,
  onConsumedCitation,
}: {
  data: Exploration;
  loading: boolean;
  onExplore: (node: Entity) => void;
  onMode: (mode: Mode) => void;
  ragOpen: boolean;
  onOpenRag: (trigger?: HTMLElement | null) => void;
  onCloseRag: () => void;
  onFocusEntityChange: (entity?: Entity) => void;
  pendingCitation: { citation: RagCitation; nonce: number } | null;
  onConsumedCitation: () => void;
}) {
  const scopeKey = `${data.root.key}/${data.mode}`;
  const [saved, setSaved] = useState(() => initial(scopeKey));
  const [overlay, setOverlay] = useState<"filter" | "legend" | null>(null);
  const [textView, setTextView] = useState(false);
  const [edgeLabels, setEdgeLabels] = useState(false);
  const [expanding, setExpanding] = useState("");
  const [error, setError] = useState("");
  const expansion = useRef<AbortController | null>(null);
  const returnFocus = useRef<HTMLElement | null>(null);
  const resultsButton = useRef<HTMLButtonElement>(null);
  const ragButton = useRef<HTMLButtonElement>(null);
  const previousScope = useRef(scopeKey);
  const current = saved.key === scopeKey ? saved : initial(scopeKey);
  const { node, edge, finding, proofNumber, isolated, pane, extra, pages, limit } = current;
  const proof = finding?.proofs[proofNumber];
  const base = useMemo(() => graphWindow(data.graph, data.root, limit), [data, limit]);
  const graph = useMemo(() => mergeGraph(base, ...extra, ...(proof ? [proof] : [])), [base, extra, proof]);
  const shown = isolated && proof ? proof : graph;
  const included = new Set(base.nodes.map((item) => item.key));
  const baseShown = data.graph.nodes.filter((item) => included.has(item.key) || graph.nodes.some((visible) => visible.key === item.key)).length;
  const outside = graph.nodes.length - baseShown;

  useEffect(() => {
    if (previousScope.current !== scopeKey) {
      previousScope.current = scopeKey;
      setExpanding("");
      setError("");
    }
    return () => expansion.current?.abort();
  }, [scopeKey]);

  useEffect(() => {
    onFocusEntityChange(node ?? data.root);
  }, [node, data.root, onFocusEntityChange]);

  useEffect(() => {
    if (ragOpen && pane !== null) {
      setSaved((old) => ({ ...(old.key === scopeKey ? old : initial(scopeKey)), pane: null }));
    }
  }, [ragOpen, pane, scopeKey]);

  useEffect(() => {
    if (!pendingCitation || pendingCitation.citation.rootKey !== data.root.key) return;
    const { citation } = pendingCitation;
    const allFindings = Object.values(data.groups).flat();
    const matched = allFindings.find((item) => item?.entity.key === citation.target.key);
    const citationEdgeKeys = citation.proof.edges.map((e) => e.key).join("|");
    let proofIndex = 0;
    if (matched) {
      const idx = matched.proofs.findIndex((p) => p.edges.map((e) => e.key).join("|") === citationEdgeKeys);
      proofIndex = idx >= 0 ? idx : 0;
    }
    const resolvedFinding: Finding = matched ?? {
      entity: citation.target,
      proofs: [citation.proof],
    };
    setSaved((old) => ({
      ...(old.key === scopeKey ? old : initial(scopeKey)),
      finding: resolvedFinding,
      proofNumber: proofIndex,
      node: undefined,
      edge: undefined,
      isolated: false,
      pane: null,
    }));
    onConsumedCitation();
  }, [pendingCitation, data, scopeKey, onConsumedCitation]);

  function update(patch: Partial<Interaction>) {
    setSaved((old) => ({ ...(old.key === scopeKey ? old : initial(scopeKey)), ...patch }));
  }

  function rememberFocus() {
    const active = document.activeElement;
    if (!pane && active instanceof HTMLElement && active !== document.body) returnFocus.current = active;
  }

  function select(item: Selection) {
    rememberFocus();
    setOverlay(null);
    onCloseRag();
    update("node" in item ? { node: item.node, edge: undefined, pane: "selection" } :
      { node: undefined, edge: item.edge, pane: "selection" });
  }

  function closeInspector() {
    update({ pane: null });
    const target = returnFocus.current?.isConnected ? returnFocus.current : resultsButton.current;
    requestAnimationFrame(() => target?.focus());
  }

  async function expand(anchor: Entity) {
    if (loading || expanding) return;
    const offset = pages[anchor.key]?.offset ?? 0;
    const controller = new AbortController();
    expansion.current = controller;
    setError("");
    setExpanding(anchor.key);
    try {
      const neighbors = await get<{ paths: FactPath[]; hasMore: boolean }>({
        action: "neighbors", key: anchor.key, mode: data.mode, offset: String(offset),
      }, controller.signal);
      if (controller.signal.aborted) return;
      setSaved((old) => {
        const current = old.key === scopeKey ? old : initial(scopeKey);
        return {
          ...current, extra: [...current.extra, ...neighbors.paths], isolated: false,
          pages: { ...current.pages, [anchor.key]: { offset: offset + neighbors.paths.length, more: neighbors.hasMore } },
        };
      });
    } catch (error) {
      if (!controller.signal.aborted) setError((error as Error).message);
    } finally {
      if (!controller.signal.aborted) setExpanding("");
    }
  }

  const controls = <>
    <GraphControl label="Graph filters" icon="filter" pressed={overlay === "filter"} onClick={() => setOverlay(overlay === "filter" ? null : "filter")} />
    <GraphControl label="Graph legend" icon="info" pressed={overlay === "legend"} onClick={() => setOverlay(overlay === "legend" ? null : "legend")} />
    <GraphControl label={textView ? "Show graph" : "Text view"} icon={textView ? "graph" : "list"} pressed={textView}
      onClick={() => { setTextView(!textView); setOverlay(null); }} />
  </>;

  return <>
    <KnowledgeGraph data={graph} root={data.root} highlight={proof} selectedNode={node} selectedEdge={edge}
      onSelect={select} isolated={isolated} showEdges={edgeLabels} controls={controls} visible={!textView} />
    <AnimatePresence>
      {textView && <motion.section className="network-text paper-surface" aria-label="Text graph view"
        initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={reveal}>
        <h2>Graph relationships</h2>
        <details>
          <summary>Entities ({shown.nodes.length})</summary>
          <ul>{shown.nodes.map((item) => <li key={item.key}>
            <button type="button" className="text-action" onClick={() => select({ node: item })}>
              <span>{item.name}</span><small>{kindNames[item.kind]}</small>
            </button>
          </li>)}</ul>
        </details>
        <ul>{shown.edges.map((item) => <li key={item.key}>
          <button type="button" className="text-action" onClick={() => select({ edge: item })}>{statement(item, shown.nodes)}</button>
        </li>)}</ul>
        {!shown.edges.length && <p>No relationships in this view.</p>}
      </motion.section>}
    </AnimatePresence>
    <div className="workspace-bottom">
      <button type="button" className="network-results paper-surface" ref={resultsButton} aria-expanded={pane === "results"}
        onClick={() => {
          if (pane === "results") closeInspector();
          else { rememberFocus(); setOverlay(null); onCloseRag(); update({ pane: "results" }); }
        }}>
        <Icon name="list" size={17} /> Results
      </button>
      <button type="button" className="rag-trigger" ref={ragButton} aria-expanded={ragOpen}
        onClick={() => {
          if (ragOpen) onCloseRag();
          else { setOverlay(null); update({ pane: null }); onOpenRag(ragButton.current); }
        }}>
        <Icon name="message" size={17} /> Ask GraphRAG
      </button>
      <div className="network-count" aria-live="polite">
        {isolated ? `${shown.nodes.length} nodes in path` : `${baseShown} of ${data.graph.nodes.length} nodes`}
        {!isolated && outside > 0 ? ` · ${outside} expanded` : ""}
      </div>
      {baseShown < data.graph.nodes.length && !isolated && <button type="button" className="text-action"
        onClick={() => update({ limit: limit + pageSize })}>Show more branches</button>}
      {proof && <button type="button" className="text-action" onClick={() => update({ finding: undefined, proofNumber: 0, isolated: false, pane: null })}>
        Clear path
      </button>}
    </div>
    <AnimatePresence>{overlay && <motion.aside className="network-popover paper-surface" key={overlay}
      aria-label={overlay === "filter" ? "Graph filters" : "Graph legend"}
      initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 6 }} transition={reveal}
      onKeyDown={(event) => { if (event.key === "Escape") setOverlay(null); }}>
      <div className="popover-heading">
        <h2>{overlay === "filter" ? "Graph filters" : "Entity types"}</h2>
        <GraphControl icon="close" label="Close graph menu" onClick={() => setOverlay(null)} />
      </div>
      {overlay === "filter" ? <>
        <label className="network-select">Evidence mode<select value={data.mode} aria-describedby="network-mode-note"
          disabled={loading} onChange={(event) => onMode(event.target.value as Mode)}>
          <option value="filtered">Evidence-filtered</option>
          <option value="exploratory">All records</option>
        </select></label>
        <p id="network-mode-note">{modeDescriptions[data.mode]}</p>
        <label className="network-checkbox"><input type="checkbox" checked={edgeLabels}
          onChange={(event) => setEdgeLabels(event.target.checked)} /> Show relationship labels</label>
      </> : <ul className="network-legend">
        {kinds.map((kind) => <li key={kind}><i style={{ background: `var(--network-${kind.toLowerCase()})` }} />{kindNames[kind]}</li>)}
      </ul>}
    </motion.aside>}</AnimatePresence>
    {error && <p className="workspace-notice" role="alert">{error}</p>}
    <NetworkInspector data={data} nodes={graph.nodes} node={node} edge={edge} finding={finding} proof={proof}
      pane={ragOpen ? null : pane} onClose={closeInspector} onExplore={onExplore} expanding={Boolean(expanding)} onExpand={(anchor) => void expand(anchor)}
      moreNeighbors={node ? pages[node.key]?.more : undefined} onEdge={(item) => select({ edge: item })}
      onPick={(result) => { onCloseRag(); update({ finding: result, proofNumber: 0, node: undefined, edge: undefined, pane: "selection", isolated: false }); }}
      proofNumber={proofNumber} onProof={(index) => update({ proofNumber: index })} isolated={isolated}
      onIsolate={() => update({ isolated: !isolated })} />
  </>;
}
