import path from "node:path";
import { describe, expect, it } from "vitest";
import { compareTargets } from "../../src/compare.js";
import { reviewTarget } from "../../src/pipeline.js";

const root = path.resolve("tests/fixtures");

describe("v9 adversarial and general-purpose fixtures", () => {
  it("recalls contrast, target size, and unlabeled fields inside open shadow roots", async () => {
    const result = await reviewTarget({
      target: path.join(root, "shadow-broken/index.html"),
      outDir: path.resolve(".eyeline/test-shadow-broken"),
      deterministicOnly: true,
      interactive: true,
    });
    const ids = new Set(result.findings.map((finding) => finding.principle_id));
    expect(result.metrics.shadowRootCount).toBeGreaterThan(0);
    expect(ids.has("a11y.contrast.aa") || ids.has("a11y.target-size")).toBe(true);
    expect(ids.has("a11y.form-label") || ids.has("a11y.focus-visible")).toBe(true);
  });

  it("keeps an accessible open shadow toolbar free of blocking findings", async () => {
    const result = await reviewTarget({
      target: path.join(root, "shadow-good/index.html"),
      outDir: path.resolve(".eyeline/test-shadow-good"),
      deterministicOnly: true,
      interactive: true,
    });
    const blocking = result.findings.filter((finding) => finding.severity === "critical" || finding.severity === "major");
    expect(blocking, blocking.map((finding) => `${finding.principle_id}: ${finding.evidence}`).join("\n")).toHaveLength(0);
  });

  it("flags a sticky header that covers a focused field", async () => {
    const result = await reviewTarget({
      target: path.join(root, "sticky-focus/index.html"),
      outDir: path.resolve(".eyeline/test-sticky-focus"),
      deterministicOnly: true,
      interactive: true,
      viewport: { name: "desktop", width: 1440, height: 900 },
    });
    expect(result.findings.some((finding) => finding.principle_id === "layout.occlusion" && /Email|email|sticky/i.test(finding.evidence))).toBe(true);
  });

  it("does not treat a legitimate nested overflow pane as occlusion", async () => {
    const result = await reviewTarget({
      target: path.join(root, "nested-scroll-good/index.html"),
      outDir: path.resolve(".eyeline/test-nested-scroll"),
      deterministicOnly: true,
      viewport: { name: "desktop", width: 1440, height: 900 },
    });
    expect(result.findings.filter((finding) => finding.principle_id === "layout.occlusion")).toHaveLength(0);
  });

  it("flags a menu popover that ignores Escape", async () => {
    const result = await reviewTarget({
      target: path.join(root, "popover-broken/index.html"),
      outDir: path.resolve(".eyeline/test-popover"),
      deterministicOnly: true,
      interactive: true,
    });
    const ids = new Set(result.findings.map((finding) => finding.principle_id));
    expect(ids.has("a11y.modal-escape") || ids.has("a11y.modal-semantics") || ids.has("a11y.modal-focus")).toBe(true);
  });

  it("audits a nested confirm dialog opened from settings", async () => {
    const result = await reviewTarget({
      target: path.join(root, "nested-modal-broken/index.html"),
      outDir: path.resolve(".eyeline/test-nested-modal"),
      deterministicOnly: true,
      interactive: true,
    });
    expect(result.findings.some((finding) => finding.principle_id.startsWith("a11y.modal-"))).toBe(true);
  });

  it("flags CJK line-height clipping", async () => {
    const result = await reviewTarget({
      target: path.join(root, "cjk-clip/index.html"),
      outDir: path.resolve(".eyeline/test-cjk-clip"),
      deterministicOnly: true,
    });
    expect(result.findings.some((finding) => finding.principle_id === "layout.text-clip" && /CJK|日本語|headline/i.test(`${finding.evidence} ${finding.selector}`))).toBe(true);
  });

  it("flags unisolated Hebrew copy mixed with a Latin URL", async () => {
    const result = await reviewTarget({
      target: path.join(root, "hebrew-bidi/index.html"),
      outDir: path.resolve(".eyeline/test-hebrew-bidi"),
      deterministicOnly: true,
    });
    expect(result.rtl).toBe(true);
    expect(result.findings.some((finding) => finding.principle_id === "rtl.bidi-mix")).toBe(true);
  });

  it("flags a late hydration banner that shifts the CTA", async () => {
    const result = await reviewTarget({
      target: path.join(root, "hydrate-late/index.html"),
      outDir: path.resolve(".eyeline/test-hydrate-late"),
      deterministicOnly: true,
    });
    expect(result.findings.some((finding) => finding.principle_id === "layout.cls")).toBe(true);
  });

  it("stays quiet on skip links, disabled controls, decorative dividers, SVG icon buttons, and off-screen slides", async () => {
    const result = await reviewTarget({
      target: path.join(root, "fp-immunity/index.html"),
      outDir: path.resolve(".eyeline/test-fp-immunity"),
      deterministicOnly: true,
      interactive: true,
    });
    const blob = result.findings.map((finding) => `${finding.principle_id} ${finding.evidence}`).join("\n");
    expect(blob).not.toMatch(/Skip to content|Archive workspace|Off-screen carousel|divider/i);
    expect(result.findings.filter((finding) => finding.severity === "critical" || finding.severity === "major")).toHaveLength(0);
  });

  it("does not flag a wrapped inline link as occluded by its own paragraph", async () => {
    const result = await reviewTarget({
      target: path.join(root, "wrapped-link/index.html"),
      outDir: path.resolve(".eyeline/test-wrapped-link"),
      deterministicOnly: true,
    });
    expect(result.findings.filter((finding) => finding.principle_id === "layout.occlusion")).toHaveLength(0);
  });

  it("rejects Goodhart fixes that hide content, shrink hit areas, or drop navigation", async () => {
    const before = path.join(root, "goodhart-before/index.html");
    const hidden = await compareTargets(before, path.join(root, "goodhart-hide/index.html"), {
      outDir: path.resolve(".eyeline/test-goodhart-hide"),
      deterministicOnly: true,
    });
    const shrunk = await compareTargets(before, path.join(root, "goodhart-shrink/index.html"), {
      outDir: path.resolve(".eyeline/test-goodhart-shrink"),
      deterministicOnly: true,
    });
    const droppedNav = await compareTargets(before, path.join(root, "goodhart-nav/index.html"), {
      outDir: path.resolve(".eyeline/test-goodhart-nav"),
      deterministicOnly: true,
    });
    expect(hidden.pairwise.winner).toBe("before");
    expect(shrunk.pairwise.winner).toBe("before");
    expect(droppedNav.pairwise.winner).toBe("before");
  });
});
