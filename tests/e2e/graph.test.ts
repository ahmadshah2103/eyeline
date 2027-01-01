import path from "node:path";
import { describe, expect, it } from "vitest";
import { runNavGraph } from "../../src/graph/run.js";

const root = path.resolve("tests/fixtures");

describe("navigation graph crawl", () => {
  it("records a durable multi-page graph with matching scent and return paths", async () => {
    const result = await runNavGraph({
      target: path.join(root, "nav-good/index.html"),
      graphPath: path.resolve(".eyeline/test-nav-good/eyeline-graph.json"),
      outDir: path.resolve(".eyeline/test-nav-good"),
      merge: false,
      maxDepth: 3,
      maxScreens: 8,
      maxTriggers: 6,
    });
    const headings = Object.values(result.graph.nodes).map((node) => node.h1);
    expect(headings).toEqual(expect.arrayContaining(["Home", "Billing", "Invoice"]));
    expect(result.graph.edges.length).toBeGreaterThan(1);
    expect(result.findings.some((finding) => finding.principle_id === "nav.scent-mismatch")).toBe(false);
    expect(result.findings.some((finding) => finding.principle_id === "nav.missing-return")).toBe(false);
    const invoice = Object.values(result.graph.nodes).find((node) => node.h1 === "Invoice");
    expect(invoice?.depth).toBeGreaterThanOrEqual(2);
    expect(invoice?.returnPaths.breadcrumb || invoice?.returnPaths.backControl || invoice?.returnPaths.activeNav).toBe(true);
  });

  it("flags a Billing trigger that lands on Account settings", async () => {
    const result = await runNavGraph({
      target: path.join(root, "nav-mismatch/index.html"),
      graphPath: path.resolve(".eyeline/test-nav-mismatch/eyeline-graph.json"),
      merge: false,
      maxDepth: 2,
      maxScreens: 4,
      maxTriggers: 4,
    });
    expect(result.findings.some((finding) => finding.principle_id === "nav.scent-mismatch" && /Billing/.test(finding.evidence))).toBe(true);
  });

  it("flags a depth-2 orphan with no breadcrumb, back control, or active nav", async () => {
    const result = await runNavGraph({
      target: path.join(root, "nav-orphan/index.html"),
      graphPath: path.resolve(".eyeline/test-nav-orphan/eyeline-graph.json"),
      merge: false,
      maxDepth: 3,
      maxScreens: 6,
      maxTriggers: 4,
    });
    const detail = Object.values(result.graph.nodes).find((node) => node.h1 === "Detail");
    expect(detail?.depth).toBeGreaterThanOrEqual(2);
    expect(result.findings.some((finding) => finding.principle_id === "nav.missing-return" && finding.screen_id === detail?.id)).toBe(true);
  });
});
