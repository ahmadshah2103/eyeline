import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import type { NavEdge, NavGraph, NavNode } from "./types.js";

export function emptyGraph(entry = ""): NavGraph {
  return {
    version: 1,
    entry,
    updatedAt: new Date().toISOString(),
    nodes: {},
    edges: [],
  };
}

export async function loadGraph(graphPath: string): Promise<NavGraph | null> {
  try {
    const raw = await readFile(graphPath, "utf8");
    const parsed = JSON.parse(raw) as NavGraph;
    if (parsed?.version !== 1 || typeof parsed.nodes !== "object" || !Array.isArray(parsed.edges)) {
      throw new Error(`Invalid navigation graph: ${graphPath}`);
    }
    return parsed;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw error;
  }
}

export async function saveGraph(graphPath: string, graph: NavGraph): Promise<void> {
  await mkdir(path.dirname(graphPath), { recursive: true });
  const next: NavGraph = { ...graph, updatedAt: new Date().toISOString() };
  await writeFile(graphPath, `${JSON.stringify(next, null, 2)}\n`);
}

export function mergeGraphs(base: NavGraph, incoming: NavGraph): NavGraph {
  const nodes: Record<string, NavNode> = { ...base.nodes };
  for (const [id, node] of Object.entries(incoming.nodes)) {
    const previous = nodes[id];
    nodes[id] = previous
      ? {
          ...previous,
          ...node,
          depth: Math.min(previous.depth, node.depth),
          trigger: previous.trigger ?? node.trigger,
        }
      : node;
  }

  const edges = new Map<string, NavEdge>();
  for (const edge of [...base.edges, ...incoming.edges]) {
    edges.set(edgeKey(edge), edge);
  }

  return {
    version: 1,
    entry: base.entry || incoming.entry,
    updatedAt: new Date().toISOString(),
    nodes,
    edges: [...edges.values()],
  };
}

export function edgeKey(edge: Pick<NavEdge, "from" | "trigger">): string {
  return `${edge.from}|${edge.trigger.selector}|${edge.trigger.label}`;
}

export function defaultGraphPath(cwd: string, explicit?: string): string {
  return path.resolve(cwd, explicit ?? "eyeline-graph.json");
}
