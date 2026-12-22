"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { rules } from "../lib/guide.ts";
import type { Entity, Mode } from "../lib/model.ts";
import { kindNames } from "../lib/model.ts";
import type { RagCitation, RagRequest, RagResponse, RagStatus } from "../lib/rag-types.ts";
import { Icon } from "./icon";

const STARTER_QUESTIONS = [
  "Mata kuliah apa yang paling relevan untuk Database Architects?",
  "Konsep apa yang dipelajari di Database Management?",
  "Which roles use Query Optimization?",
] as const;

const ROOT_KINDS = new Set(["Role", "Course", "Concept"]);

function canExploreEntity(entity: Entity): boolean {
  return ROOT_KINDS.has(entity.kind);
}

export function LandingRagLauncher() {
  const router = useRouter();
  const [question, setQuestion] = useState("");
  const [mode, setMode] = useState<Mode>("filtered");
  const inputId = useId();
  const modeId = useId();

  function launch(text: string) {
    const trimmed = text.trim();
    if (!trimmed) return;
    const params = new URLSearchParams({ by: "role", panel: "rag", ask: trimmed });
    if (mode === "exploratory") params.set("mode", "exploratory");
    router.push(`/explore?${params.toString()}`);
  }

  return (
    <div className="rag-launcher paper-surface">
      <div className="rag-launcher-head">
        <span className="section-label">Ask GraphRAG</span>
        <span className="rag-badge">Neo4j vector + full-text</span>
      </div>
      <form
        className="rag-launcher-form"
        onSubmit={(event) => {
          event.preventDefault();
          launch(question);
        }}
      >
        <label htmlFor={inputId}>Ask a question in Indonesian or English</label>
        <textarea
          id={inputId}
          rows={2}
          value={question}
          placeholder="Example: Mata kuliah apa yang paling relevan untuk Database Architects?"
          onChange={(event) => setQuestion(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.shiftKey) {
              event.preventDefault();
              launch(question);
            }
          }}
        />
        <div className="rag-launcher-controls">
          <div className="rag-mode-field">
            <label htmlFor={modeId}>Evidence scope</label>
            <select id={modeId} value={mode} onChange={(event) => setMode(event.target.value as Mode)}>
              <option value="filtered">Evidence-filtered</option>
              <option value="exploratory">All records</option>
            </select>
          </div>
          <button type="submit" className="network-action" disabled={!question.trim()}>
            <Icon name="message" size={16} />
            <span>Ask the knowledge graph</span>
          </button>
        </div>
      </form>
      <div className="rag-starters" aria-label="Sample questions">
        <p className="rag-starters-label">Try a real dataset question:</p>
        <div className="rag-starter-list">
          {STARTER_QUESTIONS.map((sample) => (
            <button key={sample} type="button" className="rag-starter-btn" onClick={() => launch(sample)}>
              <span>{sample}</span>
              <Icon name="arrow" size={15} />
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

export function RagPanel({
  open,
  mode,
  onMode,
  focusEntity,
  initialQuestion,
  onFocusCitation,
  onExploreEntity,
  onClose,
}: {
  open: boolean;
  mode: Mode;
  onMode: (mode: Mode) => void;
  focusEntity?: Entity;
  initialQuestion?: string;
  onFocusCitation: (citation: RagCitation) => void;
  onExploreEntity: (entity: Entity) => void;
  onClose: () => void;
}) {
  const [question, setQuestion] = useState(initialQuestion ?? "");
  const [submittedQuestion, setSubmittedQuestion] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [response, setResponse] = useState<RagResponse | null>(null);
  const [status, setStatus] = useState<RagStatus | null>(null);
  const [statusError, setStatusError] = useState(false);
  const [useGraphFocus, setUseGraphFocus] = useState(false);
  const contextRef = useRef<string | undefined>(undefined);

  const inputId = useId();
  const modeId = useId();
  const closeRef = useRef<HTMLButtonElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const activeQuery = useRef<AbortController | null>(null);
  const statusLoaded = useRef(false);
  const autoSubmitted = useRef("");

  const submitQuestion = useCallback(
    async (rawText: string, queryMode: Mode) => {
      const trimmed = rawText.trim();
      if (!trimmed) return;
      activeQuery.current?.abort();
      const controller = new AbortController();
      activeQuery.current = controller;

      setSubmittedQuestion(trimmed);
      setLoading(true);
      setError("");

      const payload: RagRequest = {
        question: trimmed,
        mode: queryMode,
        ...(focusEntity && useGraphFocus ? { focusKey: focusEntity.key } : {}),
        ...(contextRef.current ? { contextKey: contextRef.current } : {}),
      };

      try {
        const res = await fetch("/api/rag", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
          signal: controller.signal,
        });
        if (!res.ok) {
          const body = await res.json().catch(() => null);
          throw new Error(body?.error ?? `GraphRAG request failed (${res.status}).`);
        }
        const data = (await res.json()) as RagResponse;
        if (!controller.signal.aborted) {
          setResponse(data);
          contextRef.current = data.citations.length ? data.recommendedRoot?.key : undefined;
        }
      } catch (err) {
        if (!controller.signal.aborted) {
          setError(err instanceof Error ? err.message : "Could not reach the GraphRAG endpoint.");
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    },
    [focusEntity, useGraphFocus],
  );

  useEffect(() => {
    if (!open) return;
    requestAnimationFrame(() => {
      if (initialQuestion?.trim()) closeRef.current?.focus({ preventScroll: true });
      else textareaRef.current?.focus({ preventScroll: true });
    });
  }, [open, initialQuestion]);

  useEffect(() => {
    if (!open || statusLoaded.current) return;
    statusLoaded.current = true;
    const controller = new AbortController();
    fetch("/api/rag", { signal: controller.signal })
      .then(async (res) => {
        if (!res.ok) throw new Error("Status unavailable");
        return (await res.json()) as RagStatus;
      })
      .then((data) => {
        if (!controller.signal.aborted) setStatus(data);
      })
      .catch(() => {
        if (!controller.signal.aborted) setStatusError(true);
      });
    return () => controller.abort();
  }, [open]);

  useEffect(() => {
    const trimmed = initialQuestion?.trim() ?? "";
    if (!open || !trimmed || autoSubmitted.current === trimmed) return;
    autoSubmitted.current = trimmed;
    setQuestion(trimmed);
    void submitQuestion(trimmed, mode);
  }, [open, initialQuestion, mode, submitQuestion]);

  useEffect(() => {
    return () => activeQuery.current?.abort();
  }, []);

  if (!open) return null;



  return (
    <aside
      className="network-inspector rag-drawer paper-surface"
      aria-label="Ask GraphRAG"
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.stopPropagation();
          onClose();
        }
      }}
    >
      <div className="inspector-header rag-drawer-header">
        <span className="rag-header-title">
          <Icon name="layers" size={15} />
          <span>Neo4j GraphRAG</span>
        </span>
        <button
          type="button"
          ref={closeRef}
          className="graph-control"
          aria-label="Close GraphRAG drawer"
          title="Close GraphRAG drawer"
          onClick={onClose}
        >
          <Icon name="close" />
        </button>
      </div>

      <div className="inspector-content rag-drawer-body">
        <h2>Ask the knowledge graph</h2>

        {status && (
          <p className="rag-index-status">
            <Icon name="check" size={14} />
            <span>
              {status.vectorIndexReady && status.fulltextIndexReady
                ? "Neo4j vector + full-text ready"
                : "Fallback graph scan"}{" "}
              · {status.indexedNodes}/{status.totalNodes} indexed · {status.synthesizerProvider}
            </span>
          </p>
        )}
        {!status && statusError && <p className="rag-index-status muted">Index telemetry pending query</p>}

        {focusEntity && (
          <label className="rag-context-chip">
            <input type="checkbox" checked={useGraphFocus} onChange={event => setUseGraphFocus(event.target.checked)} />
            Use selected node: <strong>{focusEntity.name}</strong>
          </label>
        )}

        <form
          className="rag-form"
          onSubmit={(event) => {
            event.preventDefault();
            void submitQuestion(question, mode);
          }}
        >
          <label htmlFor={inputId}>Ask a question about ITS courses, concepts, or roles</label>
          <textarea
            ref={textareaRef}
            id={inputId}
            rows={3}
            value={question}
            placeholder="Ask in Indonesian or English..."
            onChange={(event) => setQuestion(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey) {
                event.preventDefault();
                void submitQuestion(question, mode);
              }
            }}
          />
          <div className="rag-form-actions">
            <label className="rag-mode-inline" htmlFor={modeId}>
              <span>Evidence</span>
              <select
                id={modeId}
                value={mode}
                disabled={loading}
                onChange={(event) => {
                  const nextMode = event.target.value as Mode;
                  onMode(nextMode);
                  if (submittedQuestion) {
                    void submitQuestion(submittedQuestion, nextMode);
                  }
                }}
              >
                <option value="filtered">Evidence-filtered</option>
                <option value="exploratory">All records</option>
              </select>
            </label>
            <button type="submit" className="network-action" disabled={loading || !question.trim()}>
              {loading ? "Searching..." : "Ask the graph"}
            </button>
          </div>
        </form>

        {loading && (
          <div className="rag-state rag-loading" role="status">
            <p>Retrieving Neo4j vector matches and proof paths...</p>
          </div>
        )}

        {!loading && error && (
          <div className="rag-state rag-error" role="alert">
            <p>{error}</p>
            <button
              type="button"
              className="secondary"
              onClick={() => void submitQuestion(submittedQuestion || question, mode)}
            >
              Retry question
            </button>
          </div>
        )}

        {!loading && !error && !response && (
          <div className="rag-empty">
            <p>
              Queries fuse Neo4j vector similarity, full-text search, and rule-based proof traversal (R1 to R3) across
              O*NET roles, CS2023 concepts, and ITS courses.
            </p>
            <p className="rag-starters-label">Starter questions:</p>
            <div className="rag-starter-list">
              {STARTER_QUESTIONS.map((sample) => (
                <button
                  key={sample}
                  type="button"
                  className="rag-starter-btn"
                  onClick={() => {
                    setQuestion(sample);
                    void submitQuestion(sample, mode);
                  }}
                >
                  <span>{sample}</span>
                  <Icon name="arrow" size={14} />
                </button>
              ))}
            </div>
          </div>
        )}

        {!loading && !error && response && (
          <div className="rag-answer-block">
            <div className="rag-answer-meta">
              <span>{response.language === "id" ? "Indonesian" : "English"}</span>
              <span>·</span>
              <span>{response.mode === "filtered" ? "Evidence-filtered" : "All records"}</span>
            </div>

            <div className="rag-answer-prose rag-structured-answer">
              <p>{response.presentation.summary}</p>
              {response.presentation.sections.map(section => (
                <section key={section.heading} className="rag-result-section">
                  <h3>{section.heading}</h3>
                  <ol className="rag-result-list">
                    {section.items.map(item => {
                      const citation = response.citations.find(c => c.id === item.citationId);
                      return <li key={item.citationId}>
                        <strong>{item.title}</strong>
                        <p>{item.explanation}</p>
                        {citation && <button type="button" className="text-action" onClick={() => onFocusCitation(citation)}>
                          {response.language === "id" ? "Lihat bukti di graf" : "View proof on graph"} <Icon name="arrow" size={14} />
                        </button>}
                      </li>;
                    })}
                  </ol>
                </section>
              ))}
              {response.presentation.note && <p className="rag-answer-note">{response.presentation.note}</p>}
              {contextRef.current && <button type="button" className="text-action"
                onClick={() => { contextRef.current = undefined; setResponse(null); setQuestion(""); setSubmittedQuestion(""); }}>
                {response.language === "id" ? "Mulai pertanyaan baru" : "Start a new question"}
              </button>}
            </div>

            <details className="rag-telemetry">
              <summary>
                <span>Retrieval trace</span>
                <small>
                  {response.telemetry.fusedAnchors} anchors · {response.telemetry.proofCount} proofs
                </small>
              </summary>
              <dl className="rag-telemetry-grid">
                <div>
                  <dt>Vector hits</dt>
                  <dd>{response.telemetry.vectorHits}</dd>
                </div>
                <div>
                  <dt>Full-text hits</dt>
                  <dd>{response.telemetry.fulltextHits}</dd>
                </div>
                <div>
                  <dt>Fused anchors</dt>
                  <dd>{response.telemetry.fusedAnchors}</dd>
                </div>
                <div>
                  <dt>Selected proofs</dt>
                  <dd>{response.telemetry.proofCount}</dd>
                </div>
                <div>
                  <dt>Index mode</dt>
                  <dd>{response.telemetry.indexMode === "neo4j-native" ? "Neo4j native" : "Fallback scan"}</dd>
                </div>
                <div>
                  <dt>Embedding</dt>
                  <dd>
                    {response.telemetry.embeddingProvider} ({response.telemetry.embeddingDimensions}d)
                  </dd>
                </div>
                <div>
                  <dt>Synthesizer</dt>
                  <dd>
                    {response.telemetry.synthesizerProvider} · {response.telemetry.synthesizerModel}
                  </dd>
                </div>
              </dl>
              {response.telemetry.fallbackReason && (
                <p className="rag-fallback-note">Note: {response.telemetry.fallbackReason}</p>
              )}
            </details>

            {response.anchors.length > 0 && (
              <details className="rag-section rag-telemetry" aria-label="Matched entities">
                <summary>Matched entities ({response.anchors.length})</summary>
                <ul className="rag-anchor-list">
                  {response.anchors.map((anchor) => {
                    const explorable = canExploreEntity(anchor.entity);
                    return (
                      <li key={anchor.entity.key}>
                        {explorable ? (
                          <button
                            type="button"
                            className="rag-anchor-btn"
                            onClick={() => onExploreEntity(anchor.entity)}
                          >
                            <span className="rag-anchor-name">{anchor.entity.name}</span>
                            <small>
                              {kindNames[anchor.entity.kind]} · {anchor.sources.join(", ")}
                            </small>
                          </button>
                        ) : (
                          <div className="rag-anchor-static">
                            <span className="rag-anchor-name">{anchor.entity.name}</span>
                            <small>
                              {kindNames[anchor.entity.kind]} · {anchor.sources.join(", ")}
                            </small>
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </details>
            )}

            <details className="rag-section rag-telemetry" aria-label="Cited proof paths">
              <summary>{response.language === "id" ? "Sumber dan jalur bukti" : "Sources and proof paths"} ({response.citations.length})</summary>
              {response.citations.length === 0 ? (
                <div className="rag-empty-citations">
                  <p className="muted">No multi-hop proof chains matched in {response.mode === "filtered" ? "Evidence-filtered" : "All records"} mode.</p>
                  {response.recommendedRoot && (
                    <button
                      type="button"
                      className="text-action"
                      onClick={() =>
                        onExploreEntity({
                          key: response.recommendedRoot!.key,
                          id: response.recommendedRoot!.key,
                          name: response.recommendedRoot!.name,
                          kind: response.recommendedRoot!.kind,
                          properties: {},
                        })
                      }
                    >
                      Open {response.recommendedRoot.name} <Icon name="arrow" size={15} />
                    </button>
                  )}
                </div>
              ) : (
                <ul className="rag-citation-list">
                  {response.citations.map((citation) => (
                    <li key={citation.id} className="rag-citation-card">
                      <div className="rag-citation-top">
                        <h4>{citation.title}</h4>
                        <div className="rag-rule-tags">
                          {citation.rules.map((rule) => (
                            <span key={rule} className="rag-rule-tag" title={rules[rule].name}>
                              {rule}
                            </span>
                          ))}
                        </div>
                      </div>
                      <p className="rag-citation-summary">{citation.summary}</p>
                      {citation.proof.edges.filter(edge => edge.type === "USES" || edge.type === "COVERS").map(edge => (
                        <p key={edge.key} className="rag-evidence-detail">
                          <strong>{edge.type}</strong>{": "}
                          {[edge.properties.audit_verdict, edge.properties.coverage_status, edge.properties.source_name,
                            edge.properties.source_page ? `p. ${edge.properties.source_page}` : undefined,
                            edge.properties.section].filter(Boolean).join(" · ")}
                          {edge.properties.syllabus_evidence && <span>{String(edge.properties.syllabus_evidence)}</span>}
                          {edge.properties.scope_caveat && <span>{String(edge.properties.scope_caveat)}</span>}
                        </p>
                      ))}
                      {citation.evidenceSources.length > 0 && (
                        <div className="rag-citation-links">
                          {citation.evidenceSources.map((src) => (
                            <a key={src.href} className="inline-link" href={src.href} target="_blank" rel="noreferrer">
                              {src.label}
                            </a>
                          ))}
                        </div>
                      )}
                      <button
                        type="button"
                        className="rag-focus-btn"
                        onClick={() => onFocusCitation(citation)}
                      >
                        <Icon name="graph" size={15} />
                        <span>Highlight on graph</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </details>
          </div>
        )}
      </div>
    </aside>
  );
}

