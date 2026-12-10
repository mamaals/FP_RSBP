"use client";

import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import type cytoscape from "cytoscape";
import type { Core, ElementDefinition, Position } from "cytoscape";
import { useReducedMotion } from "motion/react";
import type { Entity, ExplorationGraph, FactPath, Relation } from "../lib/model.ts";
import { expansionPosition, networkLayout, sizeOf } from "../lib/network-layout";
import { Icon } from "./icon";
import type { IconName } from "./icon";

export type Selection = { node: Entity } | { edge: Relation };

const panKeys: Record<string, Position> = {
  ArrowUp: { x: 0, y: 50 }, ArrowDown: { x: 0, y: -50 },
  ArrowLeft: { x: 50, y: 0 }, ArrowRight: { x: -50, y: 0 },
};

export function GraphControl({ icon, label, onClick, pressed, disabled }: {
  icon: IconName; label: string; onClick: () => void; pressed?: boolean; disabled?: boolean;
}) {
  return <button type="button" className="graph-control" aria-label={label} title={label}
    aria-pressed={pressed} disabled={disabled} onClick={onClick}>
    <Icon name={icon} />
  </button>;
}

function fit(cy: Core, duration: number) {
  const visible = cy.elements(":visible");
  if (!visible.length || !cy.width() || !cy.height()) return;
  cy.stop(true);
  const padding = cy.width() < 520 ? 24 : 76;
  if (visible.length === 1) {
    if (duration) cy.animate({ zoom: 1.15, center: { eles: visible }, duration, easing: "ease-out" });
    else { cy.zoom(1.15); cy.center(visible); }
  } else if (duration) {
    cy.animate({ fit: { eles: visible, padding }, duration, easing: "ease-out" });
  } else {
    cy.fit(visible, padding);
  }
}

function placeLabels(cy: Core, font: string) {
  const context = document.createElement("canvas").getContext("2d");
  if (!context) return;
  const zoom = cy.zoom();
  const priority = (node: cytoscape.NodeSingular) => node.hasClass("root") ? 5 :
    node.selected() || node.hasClass("hovered") ? 4 : node.hasClass("highlighted") ? 3 : 0;
  const visible = cy.nodes(":visible").toArray();
  const dots = visible.map((node) => {
    const { x, y } = node.renderedPosition();
    const radius = node.width() * zoom / 2;
    return { key: node.id(), left: x - radius, right: x + radius, top: y - radius, bottom: y + radius };
  });
  const accepted: typeof dots = [];
  const overlap = (a: typeof dots[number], b: typeof dots[number]) =>
    a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
  const ordered = [...visible].sort((a, b) => priority(b) - priority(a) || b.degree() - a.degree() || a.id().localeCompare(b.id()));
  cy.batch(() => {
    for (const node of ordered) {
      const rank = priority(node);
      const root = node.hasClass("root");
      const fontSize = (root ? 15 : 12) * zoom;
      const { x, y } = node.renderedPosition();
      const top = y + node.height() * zoom / 2 + 5 * zoom;
      context.font = `${rank ? 700 : 500} ${fontSize}px ${font}`;
      const width = Math.min(context.measureText(node.data("label")).width, (root ? 220 : 135) * zoom) + 4;
      const box = { key: node.id(), left: x - width / 2, right: x + width / 2, top, bottom: top + fontSize + 4 };
      const fits = !accepted.some((item) => overlap(box, item)) && !dots.some((item) => item.key !== box.key && overlap(box, item));
      const show = rank >= 4 || (fontSize >= (rank ? 7 : 9) && fits);
      node.toggleClass("label-hidden", !show);
      if (show) accepted.push(box);
    }
  });
}

export function KnowledgeGraph({ data, root, highlight, selectedNode, selectedEdge, onSelect, isolated, showEdges, controls, visible }: {
  data: ExplorationGraph; root: Entity; highlight?: FactPath;
  selectedNode?: Entity; selectedEdge?: Relation;
  onSelect: (item: Selection) => void;
  isolated: boolean; showEdges: boolean; controls: ReactNode; visible: boolean;
}) {
  const frame = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLDivElement>(null);
  const graph = useRef<Core | null>(null);
  const engine = useRef<typeof cytoscape | null>(null);
  const retained = useRef(new Map<string, Position>());
  const previousRoot = useRef<string>(undefined);
  const beforeIsolation = useRef<{ zoom: number; pan: Position }>(undefined);
  const focus = useRef<string>(undefined);
  const labels = useRef<() => void>(() => undefined);
  const current = useRef({ data, onSelect });
  const reduced = useReducedMotion();
  const [ready, setReady] = useState(false);
  const [error, setError] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [hover, setHover] = useState<string>();
  current.current = { data, onSelect };

  useEffect(() => {
    let cancelled = false;
    let observer: ResizeObserver | undefined;
    let labelFrame = 0;
    const element = canvas.current;
    if (!element) return;

    import("cytoscape").then(({ default: factory }) => {
      if (cancelled) return;
      engine.current = factory;
      const font = getComputedStyle(element).fontFamily;
      const cy = factory({
        container: element, layout: { name: "preset" },
        minZoom: .1, maxZoom: 3, wheelSensitivity: .23, selectionType: "single", boxSelectionEnabled: false,
        style: [
          { selector: "node", style: {
            shape: "ellipse", width: "data(size)", height: "data(size)", "background-color": "data(color)",
            label: "data(label)", "font-family": font, "font-size": 12,
            color: "#26394e", "text-valign": "bottom", "text-halign": "center", "text-margin-y": 7,
            "text-wrap": "ellipsis", "text-max-width": "135px", "min-zoomed-font-size": 8,
          } },
          { selector: "node.root", style: { "border-width": 2, "border-color": "#e9eff8", "font-weight": "bold", "font-size": 15, "min-zoomed-font-size": 6, "text-max-width": "220px" } },
          { selector: "node:selected, node:hovered, node.highlighted", style: {
            "border-width": 2, "border-color": "#1e4971", "font-weight": "bold",
            "min-zoomed-font-size": 5, "text-background-color": "#f6f9fc",
            "text-background-opacity": .95, "text-background-padding": "2px",
          } },
          { selector: "edge", style: {
            width: 1, "curve-style": "bezier", "line-color": "#94a7bb", "target-arrow-color": "#8097ad",
            "target-arrow-shape": "triangle", "arrow-scale": .65, color: "#284765", "font-size": 9,
            "min-zoomed-font-size": 7, "text-rotation": "autorotate", "text-margin-y": -5,
            "text-background-color": "#edf3f9", "text-background-opacity": 1, "text-background-padding": "2px",
          } },
          { selector: "edge.labeled, edge.selected-edge, edge.hovered", style: { label: "data(relation)" } },
          { selector: ".dimmed", style: { opacity: .24, "text-opacity": .34 } },
          { selector: "edge.highlighted, edge.selected-edge, edge.hovered", style: {
            width: 2, "line-color": "#2e5f88", "target-arrow-color": "#2e5f88", opacity: 1,
          } },
          { selector: "node:selected, node:hovered", style: { opacity: 1, "text-opacity": 1 } },
          { selector: "node.label-hidden", style: { label: "" } },
          { selector: ".excluded", style: { display: "none" } },
        ],
      });
      graph.current = cy;
      const scheduleLabels = () => {
        if (!labelFrame) labelFrame = requestAnimationFrame(() => {
          labelFrame = 0;
          if (element.clientWidth && !cy.destroyed()) placeLabels(cy, font);
        });
      };
      labels.current = scheduleLabels;
      cy.on("zoom position", scheduleLabels);
      observer = new ResizeObserver(() => {
        if (element.clientWidth && element.clientHeight) { cy.resize(); scheduleLabels(); }
      });
      observer.observe(element);
      cy.on("tap", "node, edge", ({ target }) => {
        const id: string = target.id();
        const { data, onSelect } = current.current;
        if (target.isNode()) {
          const node = data.nodes.find((item) => item.key === id);
          if (node) { focus.current = node.key; onSelect({ node }); }
        } else {
          const edge = data.edges.find((item) => item.key === id);
          if (edge) onSelect({ edge });
        }
      });
      cy.on("mouseover mouseout", "node, edge", ({ target, type }) => {
        target.toggleClass("hovered", type === "mouseover");
        setHover(type === "mouseover" ? target.data("fullName") || target.data("relation") : undefined);
        scheduleLabels();
      });
      cy.on("grab", "node", () => { cy.stop(true); });
      setReady(true);
    }).catch(() => { if (!cancelled) setError(true); });
    return () => {
      cancelled = true;
      cancelAnimationFrame(labelFrame);
      observer?.disconnect();
      graph.current?.destroy();
      graph.current = null;
    };
  }, []);

  useEffect(() => {
    const cy = graph.current;
    const factory = engine.current;
    if (!ready || !cy || !factory || !visible) return;
    cy.resize();

    const replacing = previousRoot.current !== root.key;
    const colors = getComputedStyle(canvas.current!);
    let canonical: Map<string, Position> | undefined;
    if (replacing) {
      canonical = networkLayout(factory, data, root.key);
      retained.current = new Map();
      cy.elements().remove();
      previousRoot.current = root.key;
      beforeIsolation.current = undefined;
    } else {
      cy.nodes().forEach((node) => { retained.current.set(node.id(), { ...node.position() }); });
    }

    const wanted = new Set([...data.nodes, ...data.edges].map(({ key }) => key));
    const additions: ElementDefinition[] = [];
    const moves = new Map<string, Position>();
    const nodePositions = new Map(cy.nodes().map((node) => [node.id(), node.position()]));
    const neighbors = new Map<string, string[]>();
    for (const { from, to } of data.edges) {
      if (!neighbors.has(from)) neighbors.set(from, []);
      if (!neighbors.has(to)) neighbors.set(to, []);
      neighbors.get(from)!.push(to);
      neighbors.get(to)!.push(from);
    }
    for (const node of data.nodes) {
      if (cy.getElementById(node.key).nonempty()) continue;
      const anchors = (neighbors.get(node.key) ?? []).flatMap((key) => nodePositions.get(key) ?? []);
      const target = canonical?.get(node.key) ?? retained.current.get(node.key) ??
        expansionPosition(node.key, anchors, [...nodePositions.values()]);
      const color = colors.getPropertyValue(`--network-${node.kind.toLowerCase()}`).trim();
      additions.push({
        data: { id: node.key, kind: node.kind, label: node.name, fullName: node.name, color, size: sizeOf(node.key, root.key) },
        classes: node.key === root.key ? "root" : "",
        position: !replacing && !reduced ? anchors[0] ?? target : target,
      });
      if (!replacing && !reduced) moves.set(node.key, target);
      nodePositions.set(node.key, target);
    }
    for (const edge of data.edges) {
      if (cy.getElementById(edge.key).nonempty()) continue;
      additions.push({ data: { id: edge.key, source: edge.from, target: edge.to, relation: edge.type } });
    }
    cy.batch(() => {
      cy.elements().filter((item) => !wanted.has(item.id())).remove();
      cy.add(additions);
    });
    for (const [key, position] of moves) {
      cy.getElementById(key).animate({ position }, { duration: 280, easing: "ease-out" });
    }
    if (replacing) fit(cy, 0);
  }, [data, ready, reduced, root.key, visible]);

  useEffect(() => {
    const cy = graph.current;
    if (!ready || !cy || !visible) return;
    const ids = new Set([...(highlight?.nodes ?? []), ...(highlight?.edges ?? [])].map(({ key }) => key));
    const highlighted = ids.size > 0;
    cy.batch(() => {
      cy.elements().forEach((item) => {
        item.toggleClass("highlighted", ids.has(item.id()));
        item.toggleClass("dimmed", highlighted && !ids.has(item.id()));
        item.toggleClass("excluded", isolated && highlighted && !ids.has(item.id()));
        if (item.isEdge()) {
          item.toggleClass("labeled", showEdges || ids.has(item.id()));
          item.toggleClass("selected-edge", item.id() === selectedEdge?.key);
        }
      });
      cy.nodes(":selected").unselect();
      if (selectedNode) cy.getElementById(selectedNode.key).select();
    });
    labels.current();

    if (isolated && highlighted && !beforeIsolation.current) {
      beforeIsolation.current = { zoom: cy.zoom(), pan: { ...cy.pan() } };
      fit(cy, reduced ? 0 : 280);
    } else if ((!isolated || !highlighted) && beforeIsolation.current) {
      const camera = beforeIsolation.current;
      beforeIsolation.current = undefined;
      cy.stop(true);
      if (reduced) cy.viewport(camera);
      else cy.animate({ ...camera, duration: 280, easing: "ease-out" });
    }

    if (selectedNode && focus.current === selectedNode.key) {
      const target = cy.getElementById(selectedNode.key);
      if (target.isNode() && target.nonempty()) {
        const { x, y } = target.position();
        const zoom = cy.zoom();
        const pan = { x: cy.width() * (cy.width() >= 850 ? .4 : .5) - x * zoom, y: cy.height() * .48 - y * zoom };
        if (reduced) cy.pan(pan);
        else cy.stop(true).animate({ pan, duration: 260, easing: "ease-out" });
      }
    }
    focus.current = undefined;
  }, [data, highlight, isolated, ready, reduced, selectedEdge, selectedNode, showEdges, visible]);

  useEffect(() => {
    const changed = () => {
      setFullscreen(Boolean(document.fullscreenElement));
      requestAnimationFrame(() => { if (graph.current) { graph.current.resize(); fit(graph.current, reduced ? 0 : 210); } });
    };
    document.addEventListener("fullscreenchange", changed);
    return () => document.removeEventListener("fullscreenchange", changed);
  }, [reduced]);

  function zoom(factor: number) {
    const cy = graph.current;
    if (!cy) return;
    const level = Math.max(cy.minZoom(), Math.min(cy.maxZoom(), cy.zoom() * factor));
    const target = { level, renderedPosition: { x: cy.width() / 2, y: cy.height() / 2 } };
    if (reduced) cy.zoom(target);
    else cy.stop(true).animate({ zoom: target, duration: 200, easing: "ease-out" });
  }

  function reset() {
    const cy = graph.current;
    if (!cy || !engine.current) return;
    const layout = networkLayout(engine.current, data, root.key);
    cy.nodes().forEach((node) => {
      const position = layout.get(node.id());
      if (reduced) node.position(position!);
      else node.stop(true).animate({ position }, { duration: 230, easing: "ease-out" });
    });
    window.setTimeout(() => { if (graph.current === cy) fit(cy, reduced ? 0 : 200); }, reduced ? 0 : 250);
  }

  const count = isolated && highlight ? highlight : data;
  return <div ref={frame} className="network-frame" data-nodes={count.nodes.length} data-edges={count.edges.length}>
    <div className="network-canvas" hidden={!visible} ref={canvas} role="region" tabIndex={0}
      aria-label="Knowledge graph canvas. Use arrow keys to pan, plus or minus to zoom, or open the list for keyboard exploration."
      onKeyDown={(event) => {
        const cy = graph.current;
        if (!cy) return;
        const offset = panKeys[event.key];
        if (offset) {
          event.preventDefault();
          if (reduced) cy.panBy(offset);
          else cy.stop(true).animate({ panBy: offset, duration: 125 });
        } else if (["+", "-", "="].includes(event.key)) {
          event.preventDefault();
          zoom(event.key === "-" ? .8 : 1.25);
        }
      }} />
    {visible && hover && <p className="network-tooltip" role="tooltip">{hover}</p>}
    {visible && error && <p className="network-status" role="alert">The graph could not load. Open the list to explore its relationships.</p>}
    {visible && !ready && !error && <p className="network-status" role="status">Drawing graph…</p>}
    <div className="network-tools glass-surface" role="group" aria-label="Graph controls">
      <GraphControl label="Zoom in" icon="plus" disabled={!ready || !visible} onClick={() => zoom(1.25)} />
      <GraphControl label="Zoom out" icon="minus" disabled={!ready || !visible} onClick={() => zoom(.8)} />
      <GraphControl label="Fit graph" icon="fit" disabled={!ready || !visible} onClick={() => { if (graph.current) fit(graph.current, reduced ? 0 : 250); }} />
      <GraphControl label="Reset layout" icon="reset" disabled={!ready || !visible} onClick={reset} />
      <GraphControl label={fullscreen ? "Exit fullscreen" : "Fullscreen"} icon={fullscreen ? "minimize" : "fullscreen"}
        onClick={() => {
          if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
          else void frame.current?.closest("main")?.requestFullscreen?.().catch(() => undefined);
        }} />
      <span className="tool-divider" aria-hidden="true" />
      {controls}
    </div>
  </div>;
}
