import path from "node:path";
import { describe, expect, it } from "vitest";
import { reviewTarget } from "../../src/pipeline.js";

const root = path.resolve("tests/fixtures");

describe("v5 RTL, reduced motion, and CLS audits", () => {
  it("flags left alignment, left overflow, physical spacing, and BiDi clipping on a broken RTL page", async () => {
    const result = await reviewTarget({
      target: path.join(root, "rtl-broken/index.html"),
      outDir: path.resolve(".eyeline/test-rtl-broken"),
      deterministicOnly: true,
      viewport: { name: "desktop", width: 1440, height: 900 },
    });
    const ids = new Set(result.findings.map((finding) => finding.principle_id));
    expect(result.rtl).toBe(true);
    expect(ids.has("rtl.align-left")).toBe(true);
    expect(ids.has("rtl.overflow-left")).toBe(true);
    expect(ids.has("rtl.physical-spacing")).toBe(true);
    expect(ids.has("rtl.bidi-clip")).toBe(true);
    const rtlFinding = result.findings.find((finding) => finding.principle_id.startsWith("rtl."));
    expect(rtlFinding?.resolution_options.some((option) => /start|inline|dir="auto"|logical/i.test(`${option.summary} ${option.change.suggestion}`))).toBe(true);
  });

  it("does not treat a media play glyph or already RTL-oriented arrows as unmirrored icons", async () => {
    const result = await reviewTarget({
      target: path.join(root, "rtl-media-good/index.html"),
      outDir: path.resolve(".eyeline/test-rtl-media-good"),
      deterministicOnly: true,
      viewport: { name: "desktop", width: 1440, height: 900 },
    });
    expect(result.findings.filter((finding) => finding.principle_id === "rtl.unmirrored-icon")).toHaveLength(0);
  });

  it("flags mixed Arabic and URL copy that is not isolated with bdi or dir=auto", async () => {
    const result = await reviewTarget({
      target: path.join(root, "bidi-mix/index.html"),
      outDir: path.resolve(".eyeline/test-bidi-mix"),
      deterministicOnly: true,
      viewport: { name: "mobile", width: 390, height: 844 },
    });
    expect(result.findings.some((finding) => finding.principle_id === "rtl.bidi-mix")).toBe(true);
  });

  it("flags a mobile inspector that disappears with no reopen control", async () => {
    const result = await reviewTarget({
      target: path.join(root, "hidden-panel/index.html"),
      outDir: path.resolve(".eyeline/test-hidden-panel"),
      deterministicOnly: true,
      viewport: { name: "mobile", width: 390, height: 844 },
    });
    expect(result.findings.some((finding) => finding.principle_id === "layout.hidden-panel")).toBe(true);
  });

  it("keeps a logical-property RTL page free of RTL layout findings", async () => {
    const result = await reviewTarget({
      target: path.join(root, "rtl-good/index.html"),
      outDir: path.resolve(".eyeline/test-rtl-good"),
      deterministicOnly: true,
      viewport: { name: "desktop", width: 1440, height: 900 },
    });
    const blocking = result.findings.filter((finding) => finding.principle_id.startsWith("rtl."));
    expect(result.rtl).toBe(true);
    expect(blocking, blocking.map((finding) => finding.evidence).join("\n")).toHaveLength(0);
  });

  it("simulates RTL on an LTR page when --rtl is requested", async () => {
    const result = await reviewTarget({
      target: path.join(root, "good/index.html"),
      outDir: path.resolve(".eyeline/test-rtl-sim"),
      deterministicOnly: true,
      rtl: true,
      viewport: { name: "desktop", width: 1440, height: 900 },
    });
    expect(result.rtl).toBe(true);
  });

  it("flags infinite animation and autoplay video under reduced motion", async () => {
    const result = await reviewTarget({
      target: path.join(root, "motion-broken/index.html"),
      outDir: path.resolve(".eyeline/test-motion-broken"),
      deterministicOnly: true,
      reducedMotion: true,
      viewport: { name: "desktop", width: 1440, height: 900 },
    });
    const ids = new Set(result.findings.map((finding) => finding.principle_id));
    expect(result.reducedMotion).toBe(true);
    expect(ids.has("motion.reduced-animation")).toBe(true);
    expect(ids.has("motion.autoplay-video")).toBe(true);
  });

  it("keeps a reduced-motion-aware page free of motion findings", async () => {
    const result = await reviewTarget({
      target: path.join(root, "motion-good/index.html"),
      outDir: path.resolve(".eyeline/test-motion-good"),
      deterministicOnly: true,
      reducedMotion: true,
      viewport: { name: "desktop", width: 1440, height: 900 },
    });
    const blocking = result.findings.filter((finding) => finding.principle_id.startsWith("motion."));
    expect(blocking, blocking.map((finding) => finding.evidence).join("\n")).toHaveLength(0);
  });

  it("flags a late banner that shifts the primary CTA", async () => {
    const result = await reviewTarget({
      target: path.join(root, "cls-broken/index.html"),
      outDir: path.resolve(".eyeline/test-cls-broken"),
      deterministicOnly: true,
      viewport: { name: "desktop", width: 1440, height: 900 },
    });
    const cls = result.findings.find((finding) => finding.principle_id === "layout.cls");
    expect(cls, result.findings.map((finding) => finding.principle_id).join(", ")).toBeTruthy();
    expect(cls?.evidence).toMatch(/late-banner|checkout-main|primary-cta|Cumulative Layout Shift/);
    expect(cls?.selector).toMatch(/late-banner|checkout-main|primary-cta|main/i);
  });
});
