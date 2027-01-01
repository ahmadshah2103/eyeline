import path from "node:path";
import { describe, expect, it } from "vitest";
import { reviewTarget } from "../../src/pipeline.js";

const root = path.resolve("tests/fixtures");

describe("real-world regression fixtures", () => {
  it("flags gradient contrast as needs_visual_check and keeps solid-surface AA failures", async () => {
    const result = await reviewTarget({
      target: path.join(root, "gradient/index.html"),
      outDir: path.resolve(".eyeline/test-gradient"),
      deterministicOnly: true,
      viewport: { name: "desktop", width: 1440, height: 900 },
    });
    const ids = result.findings.map((finding) => finding.principle_id);
    expect(ids).toContain("a11y.contrast.needs-visual-check");
    expect(result.findings.some((finding) => finding.principle_id === "a11y.contrast.aa" && /muted note|c4c7ce|contrast/i.test(finding.evidence))).toBe(true);
    expect(result.findings.filter((finding) => finding.principle_id === "a11y.contrast.aa" && /gradient|Ship the financial/i.test(finding.evidence))).toHaveLength(0);
  });

  it("detects sticky cookie-banner occlusion of the primary CTA", async () => {
    const result = await reviewTarget({
      target: path.join(root, "occlusion/index.html"),
      outDir: path.resolve(".eyeline/test-occlusion"),
      deterministicOnly: true,
      viewport: { name: "desktop", width: 1440, height: 900 },
    });
    const occlusion = result.findings.filter((finding) => finding.principle_id === "layout.occlusion");
    expect(occlusion.length).toBeGreaterThan(0);
    expect(occlusion.some((finding) => /Create workspace|cookie/i.test(`${finding.evidence} ${finding.selector}`))).toBe(true);
  });

  it("ignores sr-only, skip links, opacity 0, and off-screen slides", async () => {
    const result = await reviewTarget({
      target: path.join(root, "sronly/index.html"),
      outDir: path.resolve(".eyeline/test-sronly"),
      deterministicOnly: true,
      viewport: { name: "desktop", width: 1440, height: 900 },
    });
    const blob = result.findings.map((finding) => `${finding.principle_id} ${finding.evidence}`).join("\n");
    expect(blob).not.toMatch(/Skip to content|Latest commit|Toggle Design subsection|Hidden menu action|Off-screen carousel/i);
    expect(result.findings.filter((finding) => finding.severity === "critical" || finding.severity === "major")).toHaveLength(0);
  });

  it("applies 44px touch targets and overflow checks on a 390×844 viewport", async () => {
    const desktop = await reviewTarget({
      target: path.join(root, "mobile-targets/index.html"),
      outDir: path.resolve(".eyeline/test-targets-desktop"),
      deterministicOnly: true,
      viewport: { name: "desktop", width: 1440, height: 900 },
    });
    const mobile = await reviewTarget({
      target: path.join(root, "mobile-targets/index.html"),
      outDir: path.resolve(".eyeline/test-targets-mobile"),
      deterministicOnly: true,
      viewport: { name: "mobile", width: 390, height: 844 },
    });
    expect(desktop.findings.some((finding) => finding.principle_id === "a11y.target-size")).toBe(false);
    expect(mobile.findings.some((finding) => finding.principle_id === "a11y.target-size")).toBe(true);
    expect(mobile.findings.some((finding) => finding.principle_id === "type.min-size")).toBe(true);
    expect(mobile.findings.some((finding) => finding.principle_id === "layout.horizontal-overflow")).toBe(true);
  });

  it("scores modern lch colors instead of treating them as black", async () => {
    const result = await reviewTarget({
      target: path.join(root, "lch-contrast/index.html"),
      outDir: path.resolve(".eyeline/test-lch"),
      deterministicOnly: true,
      viewport: { name: "desktop", width: 1440, height: 900 },
    });
    expect(result.findings.filter((finding) => finding.principle_id === "a11y.contrast.aa")).toHaveLength(0);
  });

  it("treats caption text over a photo as needs_visual_check", async () => {
    const result = await reviewTarget({
      target: path.join(root, "image-contrast/index.html"),
      outDir: path.resolve(".eyeline/test-image-contrast"),
      deterministicOnly: true,
      viewport: { name: "desktop", width: 1440, height: 900 },
    });
    expect(result.findings.some((finding) => finding.principle_id === "a11y.contrast.needs-visual-check")).toBe(true);
    expect(result.findings.filter((finding) => finding.principle_id === "a11y.contrast.aa")).toHaveLength(0);
  });

  it("ignores a buried duplicate heading and nested tabindex fragments", async () => {
    const stacked = await reviewTarget({
      target: path.join(root, "stacked-heading/index.html"),
      outDir: path.resolve(".eyeline/test-stacked"),
      deterministicOnly: true,
      viewport: { name: "desktop", width: 1440, height: 900 },
    });
    expect(stacked.findings.filter((finding) => finding.principle_id === "a11y.contrast.aa")).toHaveLength(0);
    expect(stacked.findings.filter((finding) => /rgb\(129, 184, 26\)|129, 184, 26/.test(finding.evidence))).toHaveLength(0);

    const nested = await reviewTarget({
      target: path.join(root, "nested-controls/index.html"),
      outDir: path.resolve(".eyeline/test-nested"),
      deterministicOnly: true,
      viewport: { name: "mobile", width: 390, height: 844 },
    });
    const targetFindings = nested.findings.filter((finding) => finding.principle_id === "a11y.target-size");
    expect(targetFindings.some((finding) => /×20px|×17px/.test(finding.evidence))).toBe(false);
  });

  it("classifies a link-heavy page as dense_reference and skips naive target spam", async () => {
    const result = await reviewTarget({
      target: path.join(root, "dense-reference/index.html"),
      outDir: path.resolve(".eyeline/test-dense"),
      deterministicOnly: true,
      viewport: { name: "desktop", width: 1440, height: 900 },
    });
    expect(result.context_brief.archetype).toBe("dense_reference");
    expect(result.findings.filter((finding) => finding.principle_id === "a11y.target-size").length).toBeLessThanOrEqual(2);
    expect(result.findings.some((finding) => finding.principle_id === "attention.competing-cta")).toBe(false);
    expect(result.metrics.domNodeCount).toBeGreaterThan(100);
  });
});
