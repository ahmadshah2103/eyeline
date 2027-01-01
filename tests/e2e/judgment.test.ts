import path from "node:path";
import { describe, expect, it } from "vitest";
import { reviewTarget } from "../../src/pipeline.js";

const root = path.resolve("tests/fixtures");

describe("v10 mathematical judgment fixtures", () => {
  it("keeps a craft checkout free of judgment defects and product-decision noise", async () => {
    const result = await reviewTarget({
      target: path.join(root, "judgment-craft/index.html"),
      outDir: path.resolve(".eyeline/test-judgment-craft"),
      deterministicOnly: true,
    });
    const judgmentIds = result.objective_findings
      .map((finding) => finding.principle_id)
      .filter((id) => id.startsWith("judgment."));
    expect(judgmentIds, judgmentIds.join(", ")).toEqual([]);
    expect(result.product_decisions).toHaveLength(0);
    expect(result.judgment.typography.inversions).toBe(0);
    expect(result.timings.extractMs).toBeLessThan(250);
    expect(result.timings.judgmentMs).toBeLessThan(250);
  });

  it("detects competing CTAs as a flat salience hierarchy and a product decision", async () => {
    const result = await reviewTarget({
      target: path.join(root, "judgment-competing-cta/index.html"),
      outDir: path.resolve(".eyeline/test-judgment-cta"),
      deterministicOnly: true,
    });
    expect(result.judgment.salience.competingTie).toBe(true);
    expect(result.objective_findings.some((finding) => finding.principle_id === "judgment.salience.flat-hierarchy")).toBe(true);
    expect(result.product_decisions.some((decision) => decision.kind === "cta_priority")).toBe(true);
    expect(result.product_decisions[0]?.options.length).toBeGreaterThanOrEqual(2);
  });

  it("flags off-grid spacing jitter", async () => {
    const result = await reviewTarget({
      target: path.join(root, "judgment-offgrid/index.html"),
      outDir: path.resolve(".eyeline/test-judgment-offgrid"),
      deterministicOnly: true,
    });
    expect(result.judgment.lattice.residualNorm).toBeGreaterThan(0.3);
    expect(result.objective_findings.some((finding) => finding.principle_id === "judgment.lattice.off-grid" || finding.principle_id === "judgment.lattice.rail-fragmentation")).toBe(true);
  });

  it("flags an inverted heading hierarchy", async () => {
    const result = await reviewTarget({
      target: path.join(root, "judgment-inverted-type/index.html"),
      outDir: path.resolve(".eyeline/test-judgment-type"),
      deterministicOnly: true,
    });
    expect(result.judgment.typography.inversions).toBeGreaterThanOrEqual(1);
    expect(result.objective_findings.some((finding) => finding.principle_id === "judgment.type.inversion")).toBe(true);
  });

  it("flags bloated chrome and Hick-Hyman header load", async () => {
    const result = await reviewTarget({
      target: path.join(root, "judgment-bloated-chrome/index.html"),
      outDir: path.resolve(".eyeline/test-judgment-chrome"),
      deterministicOnly: true,
    });
    const ids = new Set(result.objective_findings.map((finding) => finding.principle_id));
    expect(ids.has("judgment.friction.chrome-ratio") || ids.has("judgment.friction.hick") || ids.has("chrome.header-overload")).toBe(true);
  });

  it("flags a bloated single-step form", async () => {
    const result = await reviewTarget({
      target: path.join(root, "judgment-bloated-form/index.html"),
      outDir: path.resolve(".eyeline/test-judgment-form"),
      deterministicOnly: true,
    });
    expect(result.judgment.friction.formFieldCount).toBeGreaterThan(7);
    expect(result.objective_findings.some((finding) => finding.principle_id === "judgment.friction.form-fields")).toBe(true);
    expect(result.context_brief.archetype).toBe("form_flow");
  });

  it("exposes the 95/5 split on the compact review contract", async () => {
    const result = await reviewTarget({
      target: path.join(root, "good/index.html"),
      configPath: path.join(root, "good/ux.config.yaml"),
      outDir: path.resolve(".eyeline/test-judgment-good"),
      deterministicOnly: true,
    });
    expect(Array.isArray(result.objective_findings)).toBe(true);
    expect(Array.isArray(result.product_decisions)).toBe(true);
    expect(result.judgment.salience.entropyNorm).toBeGreaterThanOrEqual(0);
    expect(result.judgment.lattice.gridPx === 4 || result.judgment.lattice.gridPx === 8).toBe(true);
    const blocking = result.findings.filter((finding) => finding.severity === "critical" || finding.severity === "major");
    expect(blocking, blocking.map((finding) => `${finding.principle_id}: ${finding.evidence}`).join("\n")).toHaveLength(0);
  });
});
