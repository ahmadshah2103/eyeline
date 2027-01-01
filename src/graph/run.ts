import path from "node:path";
import { analyzeGraph } from "./analyze.js";
import { crawlGraph } from "./crawl.js";
import { diffGraphs } from "./diff.js";
import { defaultGraphPath, loadGraph, mergeGraphs, saveGraph } from "./persist.js";
import type { NavGraphDiff, NavGraphOptions, NavGraphResult } from "./types.js";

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
  return {
    target: options.target,
    graphPath,
    graph,
    findings: analyzeGraph(graph),
    merged: Boolean(existing),
    nodeCount: Object.keys(graph.nodes).length,
    edgeCount: graph.edges.length,
  };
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
    "",
  ];
  for (const node of Object.values(result.graph.nodes)) {
    lines.push(`- [${node.depth}] ${node.h1 ?? node.dialogTitle ?? node.title}  ${node.id}`);
  }
  if (result.findings.length > 0) {
    lines.push("", "Findings:");
    for (const finding of result.findings) {
      lines.push(`- ${finding.severity} ${finding.principle_id}: ${finding.evidence}`);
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
