import { hasOrientation } from "./text.js";
import { edgeKey } from "./persist.js";
import type { NavEdge, NavGraph, NavGraphDiff, NavGraphFinding, NavNode } from "./types.js";

export function diffGraphs(before: NavGraph, after: NavGraph, beforePath: string, afterPath: string): NavGraphDiff {
  const afterEdges = new Map(after.edges.map((edge) => [edgeKey(edge), edge]));
  const brokenTransitions: NavEdge[] = [];
  const lostReturnPaths: Array<{ before: NavEdge; after: NavEdge }> = [];

  for (const edge of before.edges) {
    const next = afterEdges.get(edgeKey(edge));
    if (!next || next.broken || (edge.to && next.to && edge.to !== next.to)) {
      brokenTransitions.push(next ?? { ...edge, broken: true, error: "Transition missing from the later graph." });
      continue;
    }
    if (edge.returnPath && !next.returnPath) {
      lostReturnPaths.push({ before: edge, after: next });
    }
  }

  for (const edge of after.edges) {
    if (edge.broken && !brokenTransitions.some((item) => edgeKey(item) === edgeKey(edge))) {
      brokenTransitions.push(edge);
    }
  }

  const beforeDead = new Set(
    Object.values(before.nodes)
      .filter((node) => node.depth >= 2 && !hasOrientation(node.returnPaths))
      .map((node) => node.id),
  );
  const newDeadEnds = Object.values(after.nodes).filter((node) => node.depth >= 2 && !hasOrientation(node.returnPaths) && !beforeDead.has(node.id));

  const findings: NavGraphFinding[] = [
    ...brokenTransitions.map((edge) =>
      diffFinding(
        "nav.broken-transition",
        "critical",
        edge.from,
        edge.id,
        `Transition "${edge.trigger.label}" is broken or missing in the later graph.`,
        "A previously working path no longer reaches its screen.",
      ),
    ),
    ...lostReturnPaths.map(({ after: edge }) =>
      diffFinding(
        "nav.lost-return",
        "major",
        edge.to,
        edge.id,
        `Return path disappeared after "${edge.trigger.label}".`,
        "Users who follow this transition can no longer get back through breadcrumb, back, or active nav.",
      ),
    ),
    ...newDeadEnds.map((node) =>
      diffFinding(
        "nav.missing-return",
        "major",
        node.id,
        null,
        `${node.id} is a new dead end at depth ${node.depth}.`,
        "A newly reached deep screen has no breadcrumb, back control, or highlighted parent nav.",
      ),
    ),
  ];

  return { beforePath, afterPath, brokenTransitions, lostReturnPaths, newDeadEnds, findings };
}

function diffFinding(
  principle_id: string,
  severity: NavGraphFinding["severity"],
  screen_id: string | null,
  edge_id: string | null,
  evidence: string,
  user_impact: string,
): NavGraphFinding {
  return {
    id: `${principle_id}:${screen_id ?? "graph"}:${edge_id ?? "diff"}`,
    principle_id,
    severity,
    screen_id,
    edge_id,
    evidence,
    user_impact,
    resolution_options: [
      {
        id: `${principle_id}-restore`,
        summary: "Restore the previous transition or return path.",
        selector: null,
        mark_id: null,
        change: { kind: "hierarchy", suggestion: "Keep destination headings, return controls, and parent nav state stable across releases." },
        tradeoff: "Restoring the old path can preserve a label the new design wanted to rename.",
      },
    ],
  };
}

export function deadEndNodes(graph: NavGraph): NavNode[] {
  return Object.values(graph.nodes).filter((node) => node.depth >= 2 && !hasOrientation(node.returnPaths));
}
