import type cytoscape from "cytoscape";
import type { Position } from "cytoscape";
import type { ExplorationGraph } from "./model.ts";

export function sizeOf(key: string, root: string): number {
  if (key === root) return 29;
  if (key.startsWith("Role:") || key.startsWith("Course:")) return 18;
  return key.startsWith("Knowledge") ? 12 : 15;
}

function hash(key: string): number {
  let code = 2166136261;
  for (const char of key) code = Math.imul(code ^ char.charCodeAt(0), 16777619);
  return code >>> 0;
}

export function networkLayout(factory: typeof cytoscape, graph: ExplorationGraph, root: string) {
  const ordered = [...graph.nodes].sort((a, b) => a.key.localeCompare(b.key));
  const cy = factory({
    headless: true, styleEnabled: true, layout: { name: "preset" },
    style: [{ selector: "node", style: { width: "data(size)", height: "data(size)" } }],
    elements: [
      ...ordered.map(({ key }, index) => {
        const angle = index * 2.39996;
        const radius = 30 + 26 * Math.sqrt(index);
        return {
          data: { id: key, size: sizeOf(key, root) },
          position: key === root ? { x: 0, y: 0 } : { x: Math.cos(angle) * radius, y: Math.sin(angle) * radius },
        };
      }),
      ...graph.edges.map(({ key, from, to }) => ({ data: { id: key, source: from, target: to } })),
    ],
  });
  try {
    if (ordered.length > 1) {
      cy.layout({
        name: "cose", animate: false, fit: false, randomize: false, numIter: 420,
        nodeRepulsion: () => 10500, idealEdgeLength: (edge) =>
          edge.source().id() === root || edge.target().id() === root ? 112 : 90,
        nodeOverlap: 14, gravity: .34, edgeElasticity: () => 110,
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
  for (let index = 0; ; index++) {
    const angle = seed + index * 2.39996;
    const distance = 82 + Math.floor(index / 9) * 43;
    const point = { x: anchor.x + Math.cos(angle) * distance, y: anchor.y + Math.sin(angle) * distance };
    if (occupied.every((other) => Math.hypot(other.x - point.x, other.y - point.y) >= 57)) return point;
  }
}
