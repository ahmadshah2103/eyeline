import { mkdtemp, readFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { analyzeGraph } from "../../src/graph/analyze.js";
import { diffGraphs } from "../../src/graph/diff.js";
import { emptyGraph, loadGraph, mergeGraphs, saveGraph } from "../../src/graph/persist.js";
import { scentMatches } from "../../src/graph/text.js";
import type { NavEdge, NavGraph, NavNode } from "../../src/graph/types.js";

describe("navigation graph persistence and analysis", () => {
  it("matches inbound scent when the destination heading or nav repeats the trigger", () => {
    expect(scentMatches("Billing", ["Billing", "Workspace"])).toBe(true);
    expect(scentMatches("Settings & API Keys", ["Settings"])).toBe(true);
    expect(scentMatches("Billing", ["Account settings", "Account"])).toBe(false);
  });

  it("persists and merges graphs across runs", async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), "eyeline-graph-"));
    const graphPath = path.join(dir, "eyeline-graph.json");
    const first = graphWith([node("home", 0, "Home")], [edge("home", "home", "Home")]);
    await saveGraph(graphPath, first);
    const loaded = await loadGraph(graphPath);
    expect(loaded?.nodes.home?.h1).toBe("Home");

    const second = graphWith(
      [node("home", 0, "Home"), node("billing", 1, "Billing")],
      [edge("home", "billing", "Billing")],
    );
    const merged = mergeGraphs(loaded ?? emptyGraph(), second);
    await saveGraph(graphPath, merged);
    const saved = JSON.parse(await readFile(graphPath, "utf8")) as NavGraph;
    expect(Object.keys(saved.nodes).sort()).toEqual(["billing", "home"]);
    expect(saved.edges).toHaveLength(2);
  });

  it("flags inbound scent mismatch and a missing return path at depth 2", () => {
    const graph = graphWith(
      [
        node("home", 0, "Home"),
        node("account", 1, "Account settings", { activeNav: "Account" }),
        node("detail", 2, "Detail", { breadcrumb: false, backControl: false, activeNav: null }),
      ],
      [edge("home", "account", "Billing"), edge("account", "detail", "Detail")],
    );
    const findings = analyzeGraph(graph);
    expect(findings.some((finding) => finding.principle_id === "nav.scent-mismatch")).toBe(true);
    expect(findings.some((finding) => finding.principle_id === "nav.missing-return" && finding.screen_id === "detail")).toBe(true);
  });

  it("does not flag a depth-2 screen that keeps a breadcrumb", () => {
    const graph = graphWith(
      [node("home", 0, "Home"), node("billing", 1, "Billing"), node("invoice", 2, "Invoice", { breadcrumb: true, activeNav: "Billing" })],
      [edge("home", "billing", "Billing"), edge("billing", "invoice", "Invoice")],
    );
    expect(analyzeGraph(graph).some((finding) => finding.principle_id === "nav.missing-return")).toBe(false);
  });

  it("diffs broken transitions, lost return paths, and new dead ends", () => {
    const before = graphWith(
      [node("home", 0, "Home"), node("billing", 1, "Billing"), node("invoice", 2, "Invoice", { breadcrumb: true })],
      [edge("home", "billing", "Billing", true), edge("billing", "invoice", "Invoice", true)],
    );
    const after = graphWith(
      [
        node("home", 0, "Home"),
        node("billing", 1, "Billing"),
        node("invoice", 2, "Invoice", { breadcrumb: false, backControl: false, activeNav: null }),
      ],
      [edge("billing", "invoice", "Invoice", false)],
    );
    const diff = diffGraphs(before, after, "before.json", "after.json");
    expect(diff.brokenTransitions.length).toBeGreaterThan(0);
    expect(diff.lostReturnPaths).toHaveLength(1);
    expect(diff.newDeadEnds.map((item) => item.id)).toEqual(["invoice"]);
  });
});

function graphWith(nodes: NavNode[], edges: NavEdge[]): NavGraph {
  return {
    version: 1,
    entry: nodes[0]?.id ?? "",
    updatedAt: "2027-01-01T00:00:00.000Z",
    nodes: Object.fromEntries(nodes.map((item) => [item.id, item])),
    edges,
  };
}

function node(
  id: string,
  depth: number,
  h1: string,
  paths: { breadcrumb?: boolean; backControl?: boolean; activeNav?: string | null } = {},
): NavNode {
  return {
    id,
    url: `https://example.test/${id}`,
    trigger: depth === 0 ? null : h1,
    depth,
    title: h1,
    h1,
    dialogTitle: null,
    selectedTab: null,
    activeNav: paths.activeNav === undefined ? h1 : paths.activeNav,
    landmarks: [{ role: "main", label: h1 }],
    primaryActions: [],
    hierarchy: {
      h1Size: 28,
      h1Weight: 650,
      primaryCtaLabel: null,
      primaryCtaProminence: null,
      navChromeWeight: 16,
      navChromeSize: 14,
    },
    returnPaths: {
      breadcrumb: Boolean(paths.breadcrumb),
      backControl: Boolean(paths.backControl),
      activeNav: Boolean(paths.activeNav === undefined ? h1 : paths.activeNav),
    },
    visitedAt: "2027-01-01T00:00:00.000Z",
  };
}

function edge(from: string, to: string, label: string, returnPath = true): NavEdge {
  return {
    id: `${from}->${label}`,
    from,
    to,
    trigger: { label, selector: `a[href='${to}']`, role: "link" },
    latencyMs: 40,
    focusPreserved: true,
    returnPath,
    broken: false,
    error: null,
  };
}
