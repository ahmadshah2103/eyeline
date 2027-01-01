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
    expect(result.product_decisions.every((decision) => decision.options.length >= 2)).toBe(true);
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

describe("v11 high-dimensional judgment fixtures", () => {
  it("keeps the craft checkout free of v11 judgment noise", async () => {
    const result = await reviewTarget({
      target: path.join(root, "judgment-craft/index.html"),
      outDir: path.resolve(".eyeline/test-judgment-v11-craft"),
      deterministicOnly: true,
    });
    const judgmentIds = result.objective_findings.map((finding) => finding.principle_id).filter((id) => id.startsWith("judgment."));
    expect(judgmentIds, judgmentIds.join(", ")).toEqual([]);
    expect(result.judgment.brandCraft.slopScore).toBeLessThan(0.72);
    expect(result.timings.extractMs).toBeLessThan(250);
  });

  it("flags an AI-slop fingerprint", async () => {
    const result = await reviewTarget({
      target: path.join(root, "judgment-ai-slop/index.html"),
      outDir: path.resolve(".eyeline/test-judgment-slop"),
      deterministicOnly: true,
    });
    expect(result.judgment.brandCraft.slopScore).toBeGreaterThan(0.4);
    expect(
      result.objective_findings.some((finding) => finding.principle_id === "judgment.brand.slop") ||
        result.judgment.brandCraft.monotoneCards >= 3 ||
        result.judgment.brandCraft.pillInflation > 1,
    ).toBe(true);
  });

  it("flags centered floating card titles", async () => {
    const result = await reviewTarget({
      target: path.join(root, "judgment-centered-cards/index.html"),
      outDir: path.resolve(".eyeline/test-judgment-centered"),
      deterministicOnly: true,
    });
    expect(result.judgment.visualGrabbing.centeredCount).toBeGreaterThanOrEqual(2);
    expect(result.objective_findings.some((finding) => finding.principle_id.startsWith("judgment.grab."))).toBe(true);
  });

  it("flags a destructive button adjacent to the primary CTA", async () => {
    const result = await reviewTarget({
      target: path.join(root, "judgment-destructive-adjacent/index.html"),
      outDir: path.resolve(".eyeline/test-judgment-danger"),
      deterministicOnly: true,
    });
    expect(result.judgment.interactionSafety.adjacentHazards).toBeGreaterThan(0);
    expect(result.objective_findings.some((finding) => finding.principle_id === "judgment.safety.destructive-adjacent")).toBe(true);
  });

  it("flags detached form labels", async () => {
    const result = await reviewTarget({
      target: path.join(root, "judgment-gestalt-detached/index.html"),
      outDir: path.resolve(".eyeline/test-judgment-gestalt"),
      deterministicOnly: true,
    });
    expect(result.judgment.gestalt.detachedLabels).toBeGreaterThanOrEqual(1);
  });

  it("keeps the craft checkout free of v12 judgment noise", async () => {
    const result = await reviewTarget({
      target: path.join(root, "judgment-craft/index.html"),
      outDir: path.resolve(".eyeline/test-judgment-v12-craft"),
      deterministicOnly: true,
    });
    const judgmentIds = result.objective_findings.map((finding) => finding.principle_id).filter((id) => id.startsWith("judgment."));
    expect(judgmentIds, judgmentIds.join(", ")).toEqual([]);
    expect(result.timings.extractMs).toBeLessThan(250);
  });

  it("flags v12 uncanny-feel defects on the degraded fixture", async () => {
    const result = await reviewTarget({
      target: path.join(root, "judgment-v12-degraded/index.html"),
      outDir: path.resolve(".eyeline/test-judgment-v12-degraded"),
      deterministicOnly: true,
    });
    const ids = new Set(result.objective_findings.map((finding) => finding.principle_id));
    expect(
      result.judgment.uncannyFeel.falseBottom ||
        result.judgment.uncannyFeel.prisonBarCount > 0 ||
        result.judgment.uncannyFeel.spacingInversionCount > 0 ||
        result.judgment.uncannyFeel.falseAffordanceCount > 0 ||
        result.judgment.uncannyFeel.hoverJitterCount > 0 ||
        result.judgment.uncannyFeel.headlineOrphanCount > 0 ||
        result.judgment.uncannyFeel.nestedScrollTrapCount > 0,
    ).toBe(true);
    expect([...ids].some((id) => id.startsWith("judgment.uncanny.") || id.startsWith("judgment.physics."))).toBe(true);
  });

  it("fires every v12 uncanny check on the degraded fixture", async () => {
    const result = await reviewTarget({
      target: path.join(root, "judgment-v12-degraded/index.html"),
      outDir: path.resolve(".eyeline/test-judgment-v12-all-uncanny"),
      deterministicOnly: true,
    });
    const ids = new Set(result.objective_findings.map((finding) => finding.principle_id));
    for (const id of [
      "judgment.uncanny.false-bottom",
      "judgment.uncanny.prison-bar",
      "judgment.uncanny.spacing-inversion",
      "judgment.uncanny.false-affordance",
      "judgment.uncanny.invisible-affordance",
      "judgment.uncanny.hover-jitter",
      "judgment.uncanny.headline-orphan",
      "judgment.uncanny.nested-scroll",
    ]) {
      expect(ids.has(id), id).toBe(true);
    }
  });

  it("fires dark-mode physics checks on the dark fixture", async () => {
    const result = await reviewTarget({
      target: path.join(root, "judgment-v12-dark/index.html"),
      outDir: path.resolve(".eyeline/test-judgment-v12-dark-all"),
      deterministicOnly: true,
      colorScheme: "dark",
    });
    const ids = new Set(result.objective_findings.map((finding) => finding.principle_id));
    expect(ids.has("judgment.physics.elevation-monotonicity")).toBe(true);
    expect(ids.has("judgment.physics.halation")).toBe(true);
    expect(ids.has("judgment.physics.chroma-popout")).toBe(true);
  });

  it("flags dark-mode elevation or halation on the dark physics fixture", async () => {
    const result = await reviewTarget({
      target: path.join(root, "judgment-v12-dark/index.html"),
      outDir: path.resolve(".eyeline/test-judgment-v12-dark"),
      deterministicOnly: true,
      colorScheme: "dark",
    });
    expect(
      result.judgment.brandPhysics.elevationViolations > 0 ||
        result.judgment.brandPhysics.halation ||
        result.judgment.brandPhysics.whiteTextFails ||
        result.judgment.brandPhysics.dualPolarityFails,
    ).toBe(true);
  });

  it("flags a missing focus-visible delta", async () => {
    const result = await reviewTarget({
      target: path.join(root, "judgment-focus-none/index.html"),
      outDir: path.resolve(".eyeline/test-judgment-focus"),
      deterministicOnly: true,
    });
    expect(result.judgment.interactionSafety.focusVisibleOk).toBe(false);
    expect(result.objective_findings.some((finding) => finding.principle_id === "judgment.safety.focus-delta")).toBe(true);
  });
});
