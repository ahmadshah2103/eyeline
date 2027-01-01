import path from "node:path";
import { topologyFromGraph } from "../judgment/topology.js";
import type { ProductDecision } from "../types.js";
import { analyzeGraph } from "./analyze.js";
import { crawlGraph } from "./crawl.js";
import { diffGraphs } from "./diff.js";
import { defaultGraphPath, loadGraph, mergeGraphs, saveGraph } from "./persist.js";
import type { NavGraph, NavGraphDiff, NavGraphOptions, NavGraphResult } from "./types.js";

export async function runNavGraph(options: NavGraphOptions): Promise<NavGraphResult> {
  const cwd = options.cwd ?? process.cwd();
  const graphPath = defaultGraphPath(cwd, options.graphPath ?? (options.outDir ? path.join(options.outDir, "eyeline-graph.json") : undefined));
  const crawled = await crawlGraph(options);
  const existing = options.merge === false ? null : await loadGraph(graphPath);
  const graph = existing ? mergeGraphs(existing, crawled) : crawled;
  await saveGraph(graphPath, graph);
  if (options.outDir) {
    await saveGraph(path.join(options.outDir, "eyeline-graph.json"), graph);
  }
  const findings = analyzeGraph(graph);
  const topology = topologyFromGraph(graph);
  return {
    target: options.target,
    graphPath,
    graph,
    findings,
    merged: Boolean(existing),
    nodeCount: Object.keys(graph.nodes).length,
    edgeCount: graph.edges.length,
    topology,
    objective_findings: findings,
    product_decisions: graphProductDecisions(graph, topology.diameter, topology.deadEndCount),
  };
}

function graphProductDecisions(graph: NavGraph, diameter: number, deadEndCount: number): ProductDecision[] {
  if (diameter < 4 || deadEndCount > 0) return [];
  return [
    {
      id: "pd-ia-depth",
      kind: "ia_depth",
      title: "Deep information architecture vs flatter navigation",
      metric: { name: "graph_diameter", value: diameter, unit: "hops" },
      evidence: `Graph diameter is ${diameter} across ${Object.keys(graph.nodes).length} screens with oriented paths. Depth is a product IA choice.`,
      options: [
        {
          id: "ia-keep-depth",
          label: "Keep the deeper hierarchy and preserve return paths.",
          tradeoff: "Deeper IA groups complexity and lengthens the path to some actions.",
        },
        {
          id: "ia-flatten",
          label: "Flatten one level so primary actions sit closer to entry.",
          tradeoff: "Shorter paths can crowd the entry screen with more choices.",
        },
      ],
      stakeholder: "product_lead",
    },
  ];
}

export async function diffNavGraphFiles(beforePath: string, afterPath: string): Promise<NavGraphDiff> {
  const before = await loadGraph(beforePath);
  const after = await loadGraph(afterPath);
  if (!before) throw new Error(`Navigation graph not found: ${beforePath}`);
  if (!after) throw new Error(`Navigation graph not found: ${afterPath}`);
  return diffGraphs(before, after, beforePath, afterPath);
}

export function formatNavGraph(result: NavGraphResult): string {
  const lines = [
    `eyeline graph  nodes=${result.nodeCount} edges=${result.edgeCount} findings=${result.findings.length}`,
    `graph: ${result.graphPath}${result.merged ? " (merged)" : ""}`,
    `topology  sinks=${result.topology.sinkCount} dead_ends=${result.topology.deadEndCount} diameter=${result.topology.diameter} primary_depth=${result.topology.primaryActionDepth ?? "n/a"}`,
    "",
  ];
  for (const node of Object.values(result.graph.nodes)) {
    lines.push(`- [${node.depth}] ${node.h1 ?? node.dialogTitle ?? node.title}  ${node.id}`);
  }
  if (result.objective_findings.length > 0) {
    lines.push("", "objective_findings (95%):");
    for (const finding of result.objective_findings) {
      lines.push(`- ${finding.severity} ${finding.principle_id}: ${finding.evidence}`);
    }
  }
  if (result.product_decisions.length > 0) {
    lines.push("", "product_decisions (5%):");
    for (const decision of result.product_decisions) {
      lines.push(`- ${decision.id} ${decision.title}: ${decision.evidence}`);
    }
  }
  return lines.join("\n");
}

export function formatNavGraphDiff(diff: NavGraphDiff): string {
  const lines = [
    `eyeline graph diff  broken=${diff.brokenTransitions.length} lost_return=${diff.lostReturnPaths.length} new_dead_ends=${diff.newDeadEnds.length}`,
    `${diff.beforePath} → ${diff.afterPath}`,
  ];
  for (const finding of diff.findings) {
    lines.push(`- ${finding.severity} ${finding.principle_id}: ${finding.evidence}`);
  }
  return lines.join("\n");
}
