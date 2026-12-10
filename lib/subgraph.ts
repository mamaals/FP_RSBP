import type { Entity, ExplorationGraph, FactPath, Relation } from "./model.ts";

export function mergeGraph(...sources: FactPath[]): ExplorationGraph {
  const nodes = new Map<string, Entity>();
  const edges = new Map<string, Relation>();
  for (const source of sources) {
    for (const node of source.nodes) nodes.set(node.key, node);
    for (const edge of source.edges) edges.set(edge.key, edge);
  }
  return { nodes: [...nodes.values()], edges: [...edges.values()] };
}

export function graphWindow(graph: ExplorationGraph, root: Entity, limit: number): ExplorationGraph {
  if (graph.nodes.length <= limit) return graph;
  const adjacency = new Map<string, Set<string>>();
  for (const { from, to } of graph.edges) {
    if (!adjacency.has(from)) adjacency.set(from, new Set());
    if (!adjacency.has(to)) adjacency.set(to, new Set());
    adjacency.get(from)!.add(to);
    adjacency.get(to)!.add(from);
  }
  const included = new Set([root.key]);
  const queue = [root.key];
  for (let cursor = 0; cursor < queue.length && included.size < limit; cursor++) {
    for (const neighbor of [...(adjacency.get(queue[cursor]) ?? [])].sort()) {
      if (included.has(neighbor)) continue;
      included.add(neighbor);
      queue.push(neighbor);
      if (included.size === limit) break;
    }
  }
  return {
    nodes: graph.nodes.filter(({ key }) => included.has(key)),
    edges: graph.edges.filter(({ from, to }) => included.has(from) && included.has(to)),
  };
}
