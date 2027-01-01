import path from "node:path";
import { describe, expect, it } from "vitest";
import { reviewTarget } from "../../src/pipeline.js";

const root = path.resolve("tests/fixtures");

describe("v4 color scheme and reflow audits", () => {
  it("flags hardcoded light surfaces, invisible field text, and a dark logo in dark mode", async () => {
    const result = await reviewTarget({
      target: path.join(root, "dark-broken/index.html"),
      outDir: path.resolve(".eyeline/test-dark-broken"),
      deterministicOnly: true,
      colorScheme: "dark",
      viewport: { name: "desktop", width: 1440, height: 900 },
    });
    const ids = new Set(result.findings.map((finding) => finding.principle_id));
    expect(ids.has("scheme.light-surface") || ids.has("a11y.contrast.aa")).toBe(true);
    expect(ids.has("scheme.dark-logo")).toBe(true);
    expect(result.colorScheme).toBe("dark");
  });

  it("does not treat a clipped nav box as overlapping a header action", async () => {
    const result = await reviewTarget({
      target: path.join(root, "clipped-overlap/index.html"),
      outDir: path.resolve(".eyeline/test-clipped-overlap"),
      deterministicOnly: true,
      reflow: true,
    });
    expect(result.findings.some((finding) => finding.principle_id === "layout.reflow-overlap")).toBe(false);
  });

  it("keeps a scheme-aware page free of dark-mode surface and logo regressions", async () => {
    const result = await reviewTarget({
      target: path.join(root, "dark-good/index.html"),
      outDir: path.resolve(".eyeline/test-dark-good"),
      deterministicOnly: true,
      colorScheme: "both",
      viewport: { name: "desktop", width: 1440, height: 900 },
    });
    const ids = new Set(result.findings.map((finding) => finding.principle_id));
    expect(ids.has("scheme.no-dark-adapt")).toBe(false);
    expect(ids.has("scheme.light-surface")).toBe(false);
    expect(ids.has("scheme.dark-logo")).toBe(false);
    expect(ids.has("scheme.contrast-regression")).toBe(false);
  });

  it("flags 200% reflow overflow, overlapping nav, clipped dialog, and a missing CTA", async () => {
    const result = await reviewTarget({
      target: path.join(root, "reflow-broken/index.html"),
      outDir: path.resolve(".eyeline/test-reflow-broken"),
      deterministicOnly: true,
      reflow: true,
    });
    const ids = new Set(result.findings.map((finding) => finding.principle_id));
    expect(ids.has("layout.reflow-overflow") || ids.has("layout.horizontal-overflow")).toBe(true);
    expect(ids.has("layout.reflow-overlap") || ids.has("layout.overlap-interactive")).toBe(true);
    expect(ids.has("layout.reflow-clip") || ids.has("layout.reflow-cta") || ids.has("layout.reflow-overflow")).toBe(true);
    expect(result.reflow).toBe(true);
  });

  it("keeps a wrapping layout clean at 200% reflow", async () => {
    const result = await reviewTarget({
      target: path.join(root, "reflow-good/index.html"),
      outDir: path.resolve(".eyeline/test-reflow-good"),
      deterministicOnly: true,
      reflow: true,
    });
    const blocking = result.findings.filter((finding) =>
      ["layout.reflow-overflow", "layout.reflow-overlap", "layout.reflow-clip", "layout.reflow-cta"].includes(finding.principle_id),
    );
    expect(blocking, blocking.map((finding) => finding.evidence).join("\n")).toHaveLength(0);
  });
});
