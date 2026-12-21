import type cytoscape from "cytoscape";
import type { Position } from "cytoscape";
import type { ExplorationGraph } from "./model.ts";

export function networkNodeSizes(graph: ExplorationGraph, root: string) {
  const degree = new Map<string, number>();
  for (const { from, to } of graph.edges) {
    degree.set(from, (degree.get(from) ?? 0) + 1);
    degree.set(to, (degree.get(to) ?? 0) + 1);
  }
  return new Map(graph.nodes.map(({ key, kind }) => {
    const base = kind === "Role" || kind === "Course" ? 18 : kind.startsWith("Knowledge") ? 11 : 14;
    return [key, key === root ? 28 : base + Math.min(8, 2.4 * Math.sqrt(Math.max(0, (degree.get(key) ?? 1) - 1)))];
  }));
}

const goldenAngle = Math.PI * (3 - Math.sqrt(5));

function hash(key: string): number {
  let code = 2166136261;
  for (const char of key) code = Math.imul(code ^ char.charCodeAt(0), 16777619);
  return code >>> 0;
}

export function networkLayout(factory: typeof cytoscape, graph: ExplorationGraph, root: string) {
  const ordered = [...graph.nodes].sort((a, b) => a.key.localeCompare(b.key));
  const sizes = networkNodeSizes(graph, root);
  const cy = factory({
    headless: true, styleEnabled: true, layout: { name: "preset" },
    style: [{ selector: "node", style: { width: "data(size)", height: "data(size)" } }],
    elements: [
      ...ordered.map(({ key }, index) => {
        const angle = index * goldenAngle;
        const radius = 30 + 26 * Math.sqrt(index);
        return {
          data: { id: key, size: sizes.get(key) },
          position: key === root ? { x: 0, y: 0 } : { x: Math.cos(angle) * radius, y: Math.sin(angle) * radius },
        };
      }),
      ...graph.edges.map(({ key, from, to, type }) => ({ data: { id: key, source: from, target: to, type } })),
    ],
  });
  try {
    if (ordered.length > 1) {
      cy.layout({
        name: "cose", animate: false, fit: false, randomize: false, numIter: 480,
        nodeRepulsion: () => 14500,
        idealEdgeLength: (edge) => edge.data("type") === "PART_OF" ? 65 :
          edge.source().id() === root || edge.target().id() === root ? 108 : 85,
        nodeOverlap: 20, gravity: .32, edgeElasticity: () => 130,
      }).run();
    }
    const focal = cy.nodes().filter((node) => node.id() === root)[0]?.position() ?? { x: 0, y: 0 };
    return new Map(cy.nodes().map((node) => [
      node.id(),
      { x: node.position("x") - focal.x, y: node.position("y") - focal.y },
    ]));
  } finally {
    cy.destroy();
  }
}

export function expansionPosition(key: string, neighbors: Position[], occupied: Position[]): Position {
  const anchor = neighbors.length ? {
    x: neighbors.reduce((sum, point) => sum + point.x, 0) / neighbors.length,
    y: neighbors.reduce((sum, point) => sum + point.y, 0) / neighbors.length,
  } : { x: 0, y: 0 };
  const seed = hash(key) / 4294967296 * 2 * Math.PI;
  for (let ring = 0; ; ring++) {
    const distance = 84 + ring * 37;
    let best = anchor;
    let clearance = 0;
    for (let index = 0; index < 12; index++) {
      const angle = seed + index * goldenAngle;
      const point = { x: anchor.x + Math.cos(angle) * distance, y: anchor.y + Math.sin(angle) * distance };
      const nearest = occupied.reduce((limit, other) => Math.min(limit, Math.hypot(other.x - point.x, other.y - point.y)), Infinity);
      if (nearest > clearance) {
        best = point;
        clearance = nearest;
      }
    }
    if (clearance >= 54) return best;
  }
}
