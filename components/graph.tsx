"use client";

import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import type cytoscape from "cytoscape";
import type { Core, Css, EdgeSingular, ElementDefinition, Position, SingularElementArgument } from "cytoscape";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import type { Entity, ExplorationGraph, FactPath, Relation } from "../lib/model.ts";
import { expansionPosition, networkLayout, networkNodeSizes } from "../lib/network-layout";
import { Icon } from "./icon";
import type { IconName } from "./icon";

export type Selection = { node: Entity } | { edge: Relation };

const panKeys: Record<string, Position> = {
  ArrowUp: { x: 0, y: 50 }, ArrowDown: { x: 0, y: -50 },
  ArrowLeft: { x: 50, y: 0 }, ArrowRight: { x: -50, y: 0 },
};
const cameraEasing = "ease-in-out-cubic";
const settleEasing = "ease-out-cubic";
const selectionSpring = "spring(280, 27)" as Css.TransitionTimingFunction;
const labelGap = 6;
const labelPlacements = ["below", "right", "left", "above"] as const;
type LabelPlacement = typeof labelPlacements[number];

function revealElement(item: SingularElementArgument, delay: number, position?: Position) {
  const opacity = Number(item.style("opacity"));
  item.style("opacity", .04);
  if (delay) item.delay(delay);
  item.animate({ style: { opacity }, ...(position ? { position } : {}) }, {
    duration: item.isNode() ? 410 : 250, easing: settleEasing,
    complete: () => { item.removeStyle("opacity"); },
  });
}

function distancesFrom(root: string, neighbors: Map<string, string[]>) {
  const distances = new Map([[root, 0]]);
  for (const [key, distance] of distances) {
    for (const neighbor of neighbors.get(key) ?? []) {
      if (!distances.has(neighbor)) distances.set(neighbor, distance + 1);
    }
  }
  return distances;
}

export function GraphControl({ icon, label, onClick, pressed, disabled }: {
  icon: IconName; label: string; onClick: () => void; pressed?: boolean; disabled?: boolean;
}) {
  return <button type="button" className="graph-control" aria-label={label} title={label}
    aria-pressed={pressed} disabled={disabled} onClick={onClick}>
    <Icon name={icon} />
  </button>;
}

function moveCamera(cy: Core, camera: { zoom: number; pan: Position }, duration: number) {
  cy.stop(true);
  if (duration) cy.animate({ ...camera, duration, easing: cameraEasing });
  else cy.viewport(camera);
}

function fit(cy: Core, duration: number, { positions, isolated }: {
  positions?: Map<string, Position>; isolated?: boolean;
} = {}) {
  const nodes = cy.nodes(isolated ? ".highlighted" : ":visible").toArray().filter((node) => !node.hasClass("departing"));
  const canvas = cy.container()?.getBoundingClientRect();
  const inspector = isolated ? cy.container()?.closest("main")?.querySelector(".network-inspector")?.getBoundingClientRect() : undefined;
  let width = cy.width();
  let height = cy.height();
  if (canvas && inspector) {
    if (inspector.left > canvas.left + width / 2) width = inspector.left - canvas.left;
    else height = Math.min(height, inspector.top - canvas.top);
  }
  if (!nodes.length || !width || !height) return;
  let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity;
  for (const node of nodes) {
    const { x, y } = positions?.get(node.id()) ?? node.position();
    const radius = node.width() / 2;
    left = Math.min(left, x - radius);
    right = Math.max(right, x + radius);
    top = Math.min(top, y - radius);
    bottom = Math.max(bottom, y + radius);
  }
  const padding = width < 520 ? (isolated ? 62 : 24) : 46;
  const zoom = Math.max(cy.minZoom(), Math.min(isolated ? 1.4 : 1.22, (width - padding * 2) / (right - left), (height - padding * 2) / (bottom - top)));
  moveCamera(cy, { zoom, pan: { x: (width - (left + right) * zoom) / 2, y: (height - (top + bottom) * zoom) / 2 } }, duration);
}

function placeLabels(cy: Core, context: CanvasRenderingContext2D, font: string) {
  const zoom = cy.zoom();
  const width = cy.width();
  const height = cy.height();
  const priority = (node: cytoscape.NodeSingular) => node.hasClass("hovered") ? 5 : node.selected() ? 4 :
    node.hasClass("root") && !node.hasClass("dimmed") ? 3 : node.hasClass("highlighted") ? 2 : node.hasClass("nearby") ? 1 : 0;
  const visible = cy.nodes(":visible").toArray().filter((node) => !node.hasClass("departing"));
  const dots = visible.map((node) => {
    const { x, y } = node.renderedPosition();
    const radius = node.outerWidth() * zoom / 2 + 2;
    return { key: node.id(), left: x - radius, right: x + radius, top: y - radius, bottom: y + radius };
  });
  const accepted: typeof dots = [];
  cy.edges(".highlighted:visible, .selected-edge:visible, .hovered:visible").forEach((edge) => {
    if (Number.parseFloat(edge.style("font-size")) * zoom < 6) return;
    const bounds = edge.renderedBoundingBox({ includeEdges: false, includeOverlays: false });
    if (bounds.w && bounds.h) accepted.push({ key: edge.id(), left: bounds.x1, right: bounds.x2, top: bounds.y1, bottom: bounds.y2 });
  });
  const overlap = (a: typeof dots[number], b: typeof dots[number]) =>
    a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
  const ordered = [...visible].sort((a, b) => priority(b) - priority(a) || b.degree() - a.degree() || a.id().localeCompare(b.id()));
  cy.batch(() => {
    for (const node of ordered) {
      const rank = priority(node);
      let placement: LabelPlacement | "hidden" = "hidden";
      const fontSize = Number.parseFloat(node.style("font-size")) * zoom;
      if ((rank || !node.hasClass("dimmed")) && fontSize >= (rank ? 6.5 : 9.25)) {
        const { x, y } = node.renderedPosition();
        const offset = (node.height() / 2 + labelGap) * zoom;
        context.font = `${node.style("font-weight")} ${fontSize}px ${font}`;
        const labelWidth = Math.min(context.measureText(node.data("label")).width, Number.parseFloat(node.style("text-max-width")) * zoom);
        const labelHeight = fontSize * 1.15;
        for (const side of labelPlacements) {
          const left = side === "right" ? x + offset : side === "left" ? x - offset - labelWidth : x - labelWidth / 2;
          const top = side === "above" ? y - offset - labelHeight : side === "below" ? y + offset : y - labelHeight / 2;
          const box = { key: node.id(), left: left - 2, right: left + labelWidth + 2, top: top - 2, bottom: top + labelHeight + 2 };
          if (box.left < 4 || box.right > width - 4 || box.top < 4 || box.bottom > height - 4) continue;
          if (accepted.some((item) => overlap(box, item)) || dots.some((item) => item.key !== box.key && overlap(box, item))) continue;
          accepted.push(box);
          placement = side;
          break;
        }
      }
      const previous = node.scratch("labelPlacement");
      if (previous !== placement) {
        if (previous) node.removeClass(`label-${previous}`);
        node.addClass(`label-${placement}`);
        node.scratch("labelPlacement", placement);
      }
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
  const activeProof = useRef<FactPath | undefined>(undefined);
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
    let clearHover: (() => void) | undefined;
    let labelFrame = 0;
    const element = canvas.current;
    if (!element) return;

    import("cytoscape").then(({ default: factory }) => {
      if (cancelled) return;
      engine.current = factory;
      const font = getComputedStyle(element).fontFamily;
      const labelContext = document.createElement("canvas").getContext("2d");
      const cy = factory({
        container: element, layout: { name: "preset" },
        minZoom: .1, maxZoom: 3, wheelSensitivity: .23, selectionType: "single", boxSelectionEnabled: false,
        style: [
          { selector: "node, edge", style: {
            "z-index-compare": "manual", "transition-property": "opacity, line-color, target-arrow-color",
            "transition-duration": 235, "transition-timing-function": "ease-out",
          } },
          { selector: "node", style: {
            shape: "ellipse", width: "data(size)", height: "data(size)", "background-color": "data(color)",
            "border-width": 1.2, "border-color": "#fcfbf8",
            "z-index": 4, label: "data(label)", "font-family": font, "font-size": 13, "font-weight": 600,
            color: "#1e2e3d", "text-valign": "bottom", "text-halign": "center", "text-margin-y": labelGap,
            "text-outline-color": "#f3f0e8", "text-outline-width": 1.5,
            "text-wrap": "ellipsis", "text-max-width": "164px",
          } },
          { selector: "node[size >= 18]", style: { "font-size": 14.5 } },
          { selector: "node.root", style: {
            "z-index": 5, "font-weight": 800, "font-size": 16, "text-max-width": "225px", color: "#16232f",
            "border-width": 1.75, "border-color": "#fcfbf8",
          } },
          { selector: "node.highlighted", style: { "font-weight": 700, "font-size": 14, "z-index": 5 } },
          { selector: "node.root.highlighted", style: { "font-size": 16 } },
          { selector: "node:selected, node.hovered", style: {
            "outline-width": 1.5, "outline-offset": 2, "outline-color": "#1e4366", "outline-opacity": 1,
            "font-weight": 800, "text-max-width": "225px", "z-index": 6,
          } },
          { selector: "edge", style: {
            width: 1.15, opacity: .75, "z-index": 1, "curve-style": "bezier", "control-point-step-size": 24,
            "line-cap": "round", "line-color": "#7b8c9d", "target-arrow-color": "#607386",
            "target-arrow-shape": "triangle", "arrow-scale": .73, "target-distance-from-node": 2,
            color: "#2b3d4f", "font-family": font, "font-size": 10, "font-weight": 700,
            "min-zoomed-font-size": 8, "text-rotation": "autorotate", "text-margin-y": -1,
            "text-background-color": "#f3f0e8", "text-background-opacity": 1, "text-background-padding": "2px",
          } },
          { selector: "edge.single-edge", style: { "curve-style": "unbundled-bezier", "control-point-distances": 9, "control-point-weights": .52 } },
          { selector: "edge[relation = 'PART_OF']", style: { opacity: .52 } },
          { selector: "edge.labeled, edge.selected-edge, edge.hovered", style: { label: "data(relation)" } },
          { selector: "edge.labeled", style: { "text-opacity": 1, opacity: 1 } },
          { selector: ".dimmed", style: { opacity: .25, "text-opacity": 0 } },
          { selector: "edge.nearby, edge.selection-link", style: { width: 1.65, "line-color": "#456887", "target-arrow-color": "#385978", opacity: 1, "z-index": 2 } },
          { selector: "edge.highlighted, edge.selected-edge, edge.hovered", style: {
            width: 2.2, "line-color": "#1e4366", "target-arrow-color": "#1e4366", opacity: 1,
            "arrow-scale": .92, "z-index": 3, "text-opacity": 1, "min-zoomed-font-size": 6,
          } },
          { selector: "node:selected, node.hovered, node.nearby", style: { opacity: 1, "text-opacity": 1 } },
          { selector: "node.label-above", style: { "text-valign": "top", "text-margin-y": -labelGap } },
          { selector: "node.label-right", style: { "text-valign": "center", "text-halign": "right", "text-margin-x": labelGap, "text-margin-y": 0 } },
          { selector: "node.label-left", style: { "text-valign": "center", "text-halign": "left", "text-margin-x": -labelGap, "text-margin-y": 0 } },
          { selector: "node.label-hidden", style: { label: "" } },
          { selector: ".departing", style: { events: "no", label: "" } },
          { selector: ".reduce-motion", style: { "transition-duration": 0 } },
          { selector: ".excluded", style: { display: "none" } },
        ],
      });
      graph.current = cy;
      const scheduleLabels = () => {
        if (!labelFrame) labelFrame = requestAnimationFrame(() => {
          labelFrame = 0;
          if (labelContext && element.clientWidth && !cy.destroyed()) placeLabels(cy, labelContext, font);
        });
      };
      labels.current = scheduleLabels;
      cy.on("viewport position", scheduleLabels);
      void document.fonts.ready.then(() => { if (!cancelled) scheduleLabels(); });
      observer = new ResizeObserver(() => {
        if (element.clientWidth && element.clientHeight) { cy.resize(); scheduleLabels(); }
      });
      observer.observe(element);
      clearHover = () => {
        cy.elements(".hovered, .nearby").removeClass("hovered nearby");
        setHover(undefined);
        scheduleLabels();
      };
      element.addEventListener("pointerleave", clearHover);
      cy.on("tap", "node, edge", ({ target }) => {
        clearHover?.();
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
        const hovering = type === "mouseover";
        cy.batch(() => {
          target.toggleClass("hovered", hovering);
          const related = target.isNode() ? target.neighborhood() : target.connectedNodes();
          related.toggleClass("nearby", hovering);
        });
        setHover(hovering ? target.data("label") || target.data("relation") : undefined);
        scheduleLabels();
      });
      cy.on("grab", "node", ({ target }) => {
        target.stop(true).removeStyle("width height opacity");
        cy.stop(true);
      });
      cy.on("dragpan scrollzoom pinchzoom", () => cy.stop(true));
      setReady(true);
    }).catch(() => { if (!cancelled) setError(true); });
    return () => {
      cancelled = true;
      cancelAnimationFrame(labelFrame);
      if (clearHover) element.removeEventListener("pointerleave", clearHover);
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

    const firstGraph = previousRoot.current === undefined;
    const replacing = previousRoot.current !== root.key;
    const colors = getComputedStyle(canvas.current!);
    let canonical: Map<string, Position> | undefined;
    if (replacing) {
      canonical = networkLayout(factory, data, root.key);
      const nextRoot = cy.getElementById(root.key);
      const center = nextRoot.isNode() ? nextRoot.position() : {
        x: (cy.width() / 2 - cy.pan().x) / cy.zoom(),
        y: (cy.height() / 2 - cy.pan().y) / cy.zoom(),
      };
      if (!firstGraph) {
        for (const [key, position] of canonical) {
          canonical.set(key, { x: position.x + center.x, y: position.y + center.y });
        }
      }
      retained.current = new Map();
      cy.elements(".hovered, .nearby").removeClass("hovered nearby");
      setHover(undefined);
      previousRoot.current = root.key;
      beforeIsolation.current = undefined;
    }

    const wanted = new Set([...data.nodes, ...data.edges].map(({ key }) => key));
    const sizes = networkNodeSizes(data, root.key);
    const additions: ElementDefinition[] = [];
    const moves = new Map<string, Position>();
    const delays = new Map<string, number>();
    const nodePositions = new Map<string, Position>();
    cy.nodes().forEach((node) => {
      if (wanted.has(node.id())) nodePositions.set(node.id(), node.position());
    });
    const neighbors = new Map<string, string[]>();
    for (const { from, to } of data.edges) {
      if (!neighbors.has(from)) neighbors.set(from, []);
      if (!neighbors.has(to)) neighbors.set(to, []);
      neighbors.get(from)!.push(to);
      neighbors.get(to)!.push(from);
    }
    const depth = replacing ? distancesFrom(root.key, neighbors) : undefined;
    for (const node of data.nodes) {
      if (cy.getElementById(node.key).nonempty()) {
        const target = canonical?.get(node.key);
        if (target) moves.set(node.key, target);
        continue;
      }
      const anchors = (neighbors.get(node.key) ?? []).flatMap((key) => nodePositions.get(key) ?? []);
      const known = retained.current.get(node.key);
      const target = canonical?.get(node.key) ?? known ??
        expansionPosition(node.key, anchors, [...nodePositions.values()]);
      const color = colors.getPropertyValue(`--network-${node.kind.toLowerCase()}`).trim();
      const anchor = replacing ? canonical?.get(root.key) : anchors[0];
      const travel = replacing ? .7 : .28;
      const animate = !reduced && !known;
      additions.push({
        data: { id: node.key, label: node.name, color, size: sizes.get(node.key) },
        classes: node.key === root.key ? "root" : "",
        position: animate && anchor ? { x: anchor.x + (target.x - anchor.x) * travel, y: anchor.y + (target.y - anchor.y) * travel } : target,
      });
      if (animate) {
        moves.set(node.key, target);
        delays.set(node.key, replacing ? Math.min(180, (depth?.get(node.key) ?? 4) * 43) : Math.min(115, delays.size * 24));
      }
      nodePositions.set(node.key, target);
    }
    for (const edge of data.edges) {
      if (cy.getElementById(edge.key).nonempty()) continue;
      additions.push({ data: { id: edge.key, source: edge.from, target: edge.to, relation: edge.type } });
    }
    const incomingEdges: EdgeSingular[] = [];
    cy.batch(() => {
      const removed = cy.elements().filter((item) => !wanted.has(item.id()));
      if (!replacing) removed.nodes().forEach((node) => { retained.current.set(node.id(), { ...node.position() }); });
      if (removed.filter(".hovered").nonempty()) {
        cy.elements(".nearby").removeClass("nearby");
        setHover(undefined);
      }
      if (replacing && !reduced) {
        removed.filter(":visible").forEach((item) => {
          item.stop(true).addClass("departing").animate({ style: { opacity: 0 } }, {
            duration: 190, easing: "ease-out", complete: () => { if (item.hasClass("departing")) item.remove(); },
          });
        });
        removed.filter(":hidden").remove();
      } else removed.remove();
      cy.elements(".departing").filter((item) => wanted.has(item.id())).stop(true).removeStyle("opacity").removeClass("departing");
      const added = cy.add(additions);
      cy.nodes().forEach((node) => {
        if (node.hasClass("departing")) return;
        node.toggleClass("root", node.id() === root.key);
        const size = sizes.get(node.id());
        if (node.data("size") !== size) node.data("size", size);
      });
      cy.edges().forEach((edge) => {
        edge.toggleClass("single-edge", !edge.isLoop() && edge.parallelEdges().length === 1);
      });
      added.edges().forEach((edge) => { incomingEdges.push(edge); });
    });
    for (const [key, position] of moves) {
      const node = cy.getElementById(key);
      if (!node.isNode()) continue;
      const delay = delays.get(key);
      if (delay !== undefined) revealElement(node, delay, position);
      else if (reduced) node.stop(true).removeStyle("opacity width height").position(position);
      else node.stop(true).removeStyle("opacity width height").animate({ position }, { duration: 480, easing: cameraEasing });
    }
    if (!reduced) for (const edge of incomingEdges) {
      const delay = Math.max(delays.get(edge.source().id()) ?? 0, delays.get(edge.target().id()) ?? 0);
      revealElement(edge, 70 + delay);
    }
    if (replacing) fit(cy, firstGraph || reduced ? 0 : 510, { positions: canonical });
  }, [data, ready, reduced, root.key, visible]);

  useEffect(() => {
    const cy = graph.current;
    if (!ready || !cy || !visible) return;
    const ids = new Set([...(highlight?.nodes ?? []), ...(highlight?.edges ?? [])].map(({ key }) => key));
    const highlighted = ids.size > 0;
    const proofChanged = activeProof.current !== highlight;
    activeProof.current = highlight;
    if (proofChanged) cy.edges(".tracing").stop(true).removeStyle("opacity width").removeClass("tracing");
    cy.batch(() => {
      cy.elements().forEach((item) => {
        if (item.hasClass("departing")) return;
        item.toggleClass("reduce-motion", Boolean(reduced));
        item.toggleClass("highlighted", ids.has(item.id()));
        item.toggleClass("dimmed", highlighted && !ids.has(item.id()));
        item.toggleClass("excluded", isolated && highlighted && !ids.has(item.id()));
        if (item.isEdge()) {
          item.toggleClass("labeled", showEdges || ids.has(item.id()));
          item.toggleClass("selected-edge", item.id() === selectedEdge?.key);
        }
      });
      cy.edges(".selection-link").removeClass("selection-link");
      if (selectedNode && !highlighted) cy.getElementById(selectedNode.key).connectedEdges().addClass("selection-link");
      cy.nodes(":selected").filter((node) => node.id() !== selectedNode?.key).unselect();
      if (selectedNode) cy.getElementById(selectedNode.key).select();
    });
    if (!reduced && proofChanged) highlight?.edges.forEach(({ key }, index) => {
      const edge = cy.getElementById(key);
      if (edge.empty()) return;
      const width = Number.parseFloat(edge.style("width"));
      edge.stop(true).removeStyle("opacity").addClass("tracing").style("width", 1.1);
      if (index) edge.delay(index * 76);
      edge.animate({ style: { width } }, {
        duration: 230, easing: settleEasing, complete: () => { edge.removeStyle("width").removeClass("tracing"); },
      });
    });
    labels.current();

    if (isolated && highlighted && !beforeIsolation.current) {
      beforeIsolation.current = { zoom: cy.zoom(), pan: { ...cy.pan() } };
      cy.elements(".hovered, .nearby").removeClass("hovered nearby");
      setHover(undefined);
      fit(cy, reduced ? 0 : 330, { isolated });
    } else if ((!isolated || !highlighted) && beforeIsolation.current) {
      const camera = beforeIsolation.current;
      beforeIsolation.current = undefined;
      moveCamera(cy, camera, reduced ? 0 : 330);
    }

    if (selectedNode && focus.current === selectedNode.key) {
      const target = cy.getElementById(selectedNode.key);
      if (target.isNode() && target.nonempty()) {
        if (!reduced && !target.animated()) {
          const size = Number(target.data("size"));
          const diameter = size * 1.15;
          target.animate({ style: { width: diameter, height: diameter } }, { duration: 105, easing: settleEasing });
          target.animate({ style: { width: size, height: size } }, {
            duration: 215, easing: selectionSpring, complete: () => { target.removeStyle("width height"); },
          });
        }
        const { x, y } = target.position();
        const zoom = cy.zoom();
        const bottomSheet = cy.width() <= 880;
        const pan = { x: cy.width() * (bottomSheet ? .5 : .39) - x * zoom, y: cy.height() * (bottomSheet ? .27 : .48) - y * zoom };
        moveCamera(cy, { zoom, pan }, reduced ? 0 : 300);
      }
    }
    focus.current = undefined;
  }, [data, highlight, isolated, ready, reduced, selectedEdge, selectedNode, showEdges, visible]);

  useEffect(() => {
    const changed = () => {
      setFullscreen(Boolean(document.fullscreenElement));
      requestAnimationFrame(() => { if (graph.current) { graph.current.resize(); fit(graph.current, reduced ? 0 : 210, { isolated }); } });
    };
    document.addEventListener("fullscreenchange", changed);
    return () => document.removeEventListener("fullscreenchange", changed);
  }, [isolated, reduced]);

  function zoom(factor: number) {
    const cy = graph.current;
    if (!cy) return;
    const level = Math.max(cy.minZoom(), Math.min(cy.maxZoom(), cy.zoom() * factor));
    const scale = level / cy.zoom();
    const center = { x: cy.width() / 2, y: cy.height() / 2 };
    const pan = { x: center.x + (cy.pan().x - center.x) * scale, y: center.y + (cy.pan().y - center.y) * scale };
    moveCamera(cy, { zoom: level, pan }, reduced ? 0 : 220);
  }

  function reset() {
    const cy = graph.current;
    if (!cy || !engine.current) return;
    const layout = networkLayout(engine.current, data, root.key);
    const duration = reduced ? 0 : 330;
    cy.nodes().forEach((node) => {
      const position = layout.get(node.id());
      if (!position) return;
      node.stop(true).removeStyle("opacity width height");
      if (duration) node.animate({ position }, { duration, easing: cameraEasing });
      else node.position(position);
    });
    fit(cy, duration, { positions: layout, isolated });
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
    <AnimatePresence initial={false}>
      {visible && hover && <motion.p className="network-tooltip" role="tooltip"
        initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
        transition={{ duration: reduced ? 0 : .12 }}>{hover}</motion.p>}
    </AnimatePresence>
    {visible && error && <p className="network-status" role="alert">The graph could not load. Open the list to explore its relationships.</p>}
    {visible && !ready && !error && <p className="network-status" role="status">Drawing graph…</p>}
    <div className="network-tools glass-surface" role="group" aria-label="Graph controls">
      <GraphControl label="Zoom in" icon="plus" disabled={!ready || !visible} onClick={() => zoom(1.25)} />
      <GraphControl label="Zoom out" icon="minus" disabled={!ready || !visible} onClick={() => zoom(.8)} />
      <GraphControl label="Fit graph" icon="fit" disabled={!ready || !visible} onClick={() => { if (graph.current) fit(graph.current, reduced ? 0 : 330, { isolated }); }} />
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
