import { loadGraph, defaultGraphPath } from "../graph/persist.js";
import type { NavGraph, NavNode } from "../graph/types.js";
import type { PageSnapshot } from "../types.js";
import type { TopologyInvariant } from "./types.js";

export async function computeTopology(input: {
  snapshot: PageSnapshot;
  cwd: string;
  graphPath?: string;
  graph?: NavGraph | null;
}): Promise<TopologyInvariant> {
  const graph = input.graph ?? (await loadGraph(defaultGraphPath(input.cwd, input.graphPath)));
  if (!graph || Object.keys(graph.nodes).length === 0) {
    return emptyTopology(0);
  }
  return topologyFromGraph(graph, input.snapshot.url);
}

export function topologyFromGraph(graph: NavGraph, currentUrl?: string): TopologyInvariant {
  const nodes = Object.values(graph.nodes);
  const ids = nodes.map((node) => node.id);
  const adjacency = new Map<string, string[]>();
  for (const id of ids) adjacency.set(id, []);
  for (const edge of graph.edges) {
    if (!edge.to || edge.broken) continue;
    const list = adjacency.get(edge.from) ?? [];
    list.push(edge.to);
    adjacency.set(edge.from, list);
  }

  const sinks = ids.filter((id) => (adjacency.get(id) ?? []).length === 0);
  const deadEnds = nodes.filter((node) => isDeadEnd(node, adjacency.get(node.id) ?? [])).length;
  const diameter = graphDiameter(ids, adjacency);
  const entry = graph.entry && graph.nodes[graph.entry] ? graph.entry : ids[0] ?? "";
  const depths = shortestDepths(entry, adjacency);
  const primaryDepths = nodes
    .filter((node) => node.primaryActions.length > 0)
    .map((node) => depths.get(node.id))
    .filter((depth): depth is number => depth !== undefined);
  const current = currentUrl ? nodes.find((node) => urlsMatch(node.url, currentUrl)) : undefined;

  return {
    graphPresent: true,
    nodeCount: nodes.length,
    edgeCount: graph.edges.length,
    sinkCount: sinks.length,
    deadEndCount: deadEnds,
    diameter,
    primaryActionDepth: primaryDepths.length > 0 ? Math.min(...primaryDepths) : null,
    currentDepth: current?.depth ?? 0,
  };
}

function isDeadEnd(node: NavNode, outbound: string[]): boolean {
  if (outbound.length > 0) return false;
  if (node.depth < 1) return false;
  return !node.returnPaths.breadcrumb && !node.returnPaths.backControl && !node.returnPaths.activeNav;
}

function shortestDepths(entry: string, adjacency: Map<string, string[]>): Map<string, number> {
  const depths = new Map<string, number>();
  if (!entry) return depths;
  const queue = [entry];
  depths.set(entry, 0);
  while (queue.length > 0) {
    const current = queue.shift()!;
    const depth = depths.get(current) ?? 0;
    for (const next of adjacency.get(current) ?? []) {
      if (depths.has(next)) continue;
      depths.set(next, depth + 1);
      queue.push(next);
    }
  }
  return depths;
}

function graphDiameter(ids: string[], adjacency: Map<string, string[]>): number {
  let diameter = 0;
  for (const start of ids) {
    const depths = shortestDepths(start, adjacency);
    for (const depth of depths.values()) diameter = Math.max(diameter, depth);
  }
  return diameter;
}

function urlsMatch(a: string, b: string): boolean {
  try {
    const left = new URL(a, "http://eyeline.local");
    const right = new URL(b, "http://eyeline.local");
    return left.pathname === right.pathname && left.search === right.search;
  } catch {
    return a === b;
  }
}

function emptyTopology(currentDepth: number): TopologyInvariant {
  return {
    graphPresent: false,
    nodeCount: 0,
    edgeCount: 0,
    sinkCount: 0,
    deadEndCount: 0,
    diameter: 0,
    primaryActionDepth: null,
    currentDepth,
  };
}
