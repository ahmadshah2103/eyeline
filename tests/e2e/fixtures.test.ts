import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { compareTargets } from "../../src/compare.js";
import { contextTarget, reviewTarget } from "../../src/pipeline.js";

const root = path.resolve("tests/fixtures");

describe("fixture precision suite", () => {
  it("recalls rainbow color soup, header overload, and competing CTAs", async () => {
    const result = await reviewTarget({
      target: path.join(root, "rainbow/index.html"),
      configPath: path.join(root, "rainbow/ux.config.yaml"),
      outDir: path.resolve(".eyeline/test-rainbow"),
      deterministicOnly: true,
    });
    const ids = new Set(result.findings.map((finding) => finding.principle_id));
    expect(ids.has("color.saturated-hue-budget")).toBe(true);
    expect(ids.has("chrome.header-overload")).toBe(true);
    expect(ids.has("attention.competing-cta") || ids.has("attention.single-high")).toBe(true);
    expect(result.findings.every((finding) => finding.resolution_options.length >= 1)).toBe(true);
    expect(result.findings.every((finding) => finding.user_impact.length > 0)).toBe(true);
    expect(result.context_brief.persona?.id).toBe("marketer");
    expect(result.metrics.headerActionCount).toBeGreaterThanOrEqual(12);
    expect(result.metrics.distinctSaturatedHues).toBeGreaterThan(2);
    expect(result.annotated_image_path).toContain("annotated.png");
  });

  it("recalls clipped text, contrast, tiny targets, and overflow", async () => {
    const result = await reviewTarget({
      target: path.join(root, "clipped/index.html"),
      configPath: path.join(root, "clipped/ux.config.yaml"),
      outDir: path.resolve(".eyeline/test-clipped"),
      deterministicOnly: true,
    });
    const ids = new Set(result.findings.map((finding) => finding.principle_id));
    expect(ids.has("a11y.contrast.aa")).toBe(true);
    expect(ids.has("layout.text-clip")).toBe(true);
    expect(ids.has("a11y.target-size")).toBe(true);
    expect(ids.has("layout.horizontal-overflow")).toBe(true);
  });

  it("keeps false positives near zero on the clean Linear dashboard", async () => {
    const result = await reviewTarget({
      target: path.join(root, "good/index.html"),
      configPath: path.join(root, "good/ux.config.yaml"),
      outDir: path.resolve(".eyeline/test-good"),
      deterministicOnly: true,
    });
    const blocking = result.findings.filter((finding) => finding.severity === "critical" || finding.severity === "major");
    expect(blocking, blocking.map((finding) => `${finding.principle_id}: ${finding.evidence}`).join("\n")).toHaveLength(0);
    expect(result.findings.length).toBeLessThanOrEqual(2);
    expect(result.context_brief.workflow?.primary_cta).toBe("New issue");
    expect(result.attention.primaryCtaSelector).toBeTruthy();
  });
});

describe("closed-loop agent workflow", () => {
  it("runs ux_context → ux_review → judgment-driven fix → ux_compare", async () => {
    const before = path.join(root, "rainbow/index.html");
    const configPath = path.join(root, "rainbow/ux.config.yaml");
    const context = await contextTarget({
      target: before,
      configPath,
      outDir: path.resolve(".eyeline/loop-context"),
    });
    expect(context.context_brief.layout.regions.length).toBeGreaterThan(0);
    expect(context.context_brief.user_goal.length).toBeGreaterThan(10);
    expect(context.context_brief.attention_distribution).toBeTruthy();

    const review = await reviewTarget({
      target: before,
      configPath,
      outDir: path.resolve(".eyeline/loop-review"),
      deterministicOnly: true,
    });
    expect(review.findings.length).toBeGreaterThan(0);
    expect(review.context_brief.screen_intent).toContain("Launch campaign");

    const afterDir = path.resolve(".eyeline/loop-fixed");
    await mkdir(afterDir, { recursive: true });
    const after = path.join(afterDir, "index.html");
    await writeFile(after, fixedRainbowHtml(), "utf8");

    const compared = await compareTargets(before, after, {
      configPath,
      outDir: path.resolve(".eyeline/loop-compare"),
      deterministicOnly: true,
    });
    expect(compared.pairwise.winner).toBe("after");
    expect(compared.after.findings.length).toBeLessThan(compared.before.findings.length);
    expect(compared.resolved.length).toBeGreaterThan(0);
  });
});

function fixedRainbowHtml(): string {
  return `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <title>Campaign control</title>
    <style>
      body { margin: 0; font-family: Inter, sans-serif; background: #f7f8f8; color: #1b1b1f; }
      header { display: flex; justify-content: space-between; align-items: center; padding: 16px 24px; border-bottom: 1px solid #e6e7e9; }
      header h1 { margin: 0; font-size: 18px; }
      header nav a { display: inline-flex; min-height: 32px; align-items: center; color: #1b1b1f; }
      .quiet { background: transparent; border: 1px solid #d4d5d8; min-height: 32px; padding: 0 12px; border-radius: 6px; }
      .primary { background: #3b5bdb; color: #fff; border: 0; min-height: 32px; padding: 0 14px; border-radius: 6px; font-weight: 600; }
      main { padding: 24px; }
      .card { background: #fff; border: 1px solid #e6e7e9; border-radius: 8px; padding: 16px; margin-bottom: 12px; }
    </style>
  </head>
  <body>
    <header>
      <h1>Campaign control</h1>
      <nav>
        <a href="#inbox">Inbox</a>
        <a href="#help">Help</a>
      </nav>
      <div>
        <button class="quiet" type="button">Export</button>
        <button class="primary" type="button">Launch campaign</button>
      </div>
    </header>
    <main>
      <div class="card">Acquisition is on track.</div>
      <div class="card">Retention needs a copy edit, not a second primary CTA.</div>
      <p>Keep campaign status, acquisition, activation, retention, revenue, referral, and ops visible after the hierarchy fix.</p>
      <p>Limited-time promo is gone. Launch campaign remains the single primary action.</p>
    </main>
  </body>
</html>`;
}
