import path from "node:path";
import { describe, expect, it } from "vitest";
import { reviewTarget } from "../../src/pipeline.js";

const root = path.resolve("tests/fixtures");

describe("v3 interactive and mobile precision", () => {
  it("keeps compact header/footer/inline links and mock UI off the mobile target list", async () => {
    const result = await reviewTarget({
      target: path.join(root, "mobile-mock/index.html"),
      outDir: path.resolve(".eyeline/test-mobile-mock"),
      deterministicOnly: true,
      viewport: { name: "mobile", width: 390, height: 844 },
    });
    const blob = result.findings.map((finding) => `${finding.principle_id} ${finding.evidence} ${finding.selector}`).join("\n");
    expect(blob).not.toMatch(/Inbox|My issues|ENG-204|Privacy|product docs/i);
    expect(result.findings.some((finding) => finding.principle_id === "a11y.target-size")).toBe(true);
    expect(result.findings.filter((finding) => finding.principle_id === "type.min-size")).toHaveLength(0);
  });

  it("flags missing keyboard focus indicators", async () => {
    const result = await reviewTarget({
      target: path.join(root, "focus-missing/index.html"),
      outDir: path.resolve(".eyeline/test-focus-missing"),
      deterministicOnly: true,
      interactive: true,
    });
    expect(result.findings.some((finding) => finding.principle_id === "a11y.focus-visible")).toBe(true);
  });

  it("flags unlabeled fields, silent invalid submit, and unclear disabled buttons", async () => {
    const result = await reviewTarget({
      target: path.join(root, "form-broken/index.html"),
      outDir: path.resolve(".eyeline/test-form-broken"),
      deterministicOnly: true,
      interactive: true,
    });
    const ids = new Set(result.findings.map((finding) => finding.principle_id));
    expect(ids.has("a11y.form-label")).toBe(true);
    expect(ids.has("a11y.form-error")).toBe(true);
    expect(ids.has("a11y.button-state")).toBe(true);
  });

  it("flags a command palette that opens without dialog semantics, backdrop, Escape, or focus containment", async () => {
    const result = await reviewTarget({
      target: path.join(root, "modal-nonsemantic/index.html"),
      outDir: path.resolve(".eyeline/test-modal-nonsemantic"),
      deterministicOnly: true,
      interactive: true,
    });
    const ids = new Set(result.findings.map((finding) => finding.principle_id));
    expect(ids.has("a11y.modal-semantics")).toBe(true);
    expect(ids.has("a11y.modal-backdrop")).toBe(true);
    expect(ids.has("a11y.modal-escape")).toBe(true);
    expect(ids.has("a11y.modal-focus")).toBe(true);
    expect(ids.has("a11y.form-label")).toBe(true);
  });

  it("flags a menu dialog that lacks backdrop, Escape close, and focus containment", async () => {
    const result = await reviewTarget({
      target: path.join(root, "modal-broken/index.html"),
      outDir: path.resolve(".eyeline/test-modal-broken"),
      deterministicOnly: true,
      interactive: true,
    });
    const ids = new Set(result.findings.map((finding) => finding.principle_id));
    expect(ids.has("a11y.modal-backdrop")).toBe(true);
    expect(ids.has("a11y.modal-escape")).toBe(true);
    expect(ids.has("a11y.modal-focus")).toBe(true);
  });

  it("audits a SaaS dashboard form and search modal", async () => {
    const result = await reviewTarget({
      target: path.join(root, "saas-flow/index.html"),
      outDir: path.resolve(".eyeline/test-saas-flow"),
      deterministicOnly: true,
      interactive: true,
      viewport: { name: "desktop", width: 1440, height: 900 },
    });
    const ids = new Set(result.findings.map((finding) => finding.principle_id));
    expect(ids.has("a11y.form-label")).toBe(true);
    expect(ids.has("a11y.modal-backdrop") || ids.has("a11y.modal-escape") || ids.has("a11y.modal-focus")).toBe(true);
    expect(result.context_brief.archetype === "app_dashboard" || result.context_brief.archetype === "form_flow").toBe(true);
    expect(result.annotated_image_path).toContain("annotated.png");
  });

  it("reaches an SPA screen with --click and audits a Settings drawer trigger", async () => {
    const spa = await reviewTarget({
      target: path.join(root, "spa-click/index.html"),
      outDir: path.resolve(".eyeline/test-spa-click"),
      deterministicOnly: true,
      clicks: ["#open-detail"],
      waitFor: "#detail.is-open",
    });
    const spaText = `${spa.context_brief.screen_intent} ${spa.marks.map((mark) => mark.name).join(" ")}`;
    expect(spaText).toMatch(/Filtered ANN|Stop|Cycle 7|detail/i);

    const withoutClick = await reviewTarget({
      target: path.join(root, "spa-click/index.html"),
      outDir: path.resolve(".eyeline/test-spa-home"),
      deterministicOnly: true,
    });
    const homeText = `${withoutClick.context_brief.screen_intent} ${withoutClick.marks.map((mark) => mark.name).join(" ")}`;
    expect(homeText).toMatch(/Project list|Open Filtered ANN/i);
  });

  it("flags pointer-only table rows and a Settings drawer that does not contain focus", async () => {
    const rows = await reviewTarget({
      target: path.join(root, "pointer-row/index.html"),
      outDir: path.resolve(".eyeline/test-pointer-row"),
      deterministicOnly: true,
      interactive: true,
    });
    expect(rows.findings.some((finding) => finding.principle_id === "a11y.keyboard-access")).toBe(true);

    const drawer = await reviewTarget({
      target: path.join(root, "settings-drawer/index.html"),
      outDir: path.resolve(".eyeline/test-settings-drawer"),
      deterministicOnly: true,
      interactive: true,
    });
    const ids = new Set(drawer.findings.map((finding) => finding.principle_id));
    expect(ids.has("a11y.modal-focus")).toBe(true);

    const shell = await reviewTarget({
      target: path.join(root, "app-shell/index.html"),
      outDir: path.resolve(".eyeline/test-app-shell"),
      deterministicOnly: true,
    });
    expect(shell.context_brief.archetype).toBe("app_dashboard");
    expect(shell.findings.some((finding) => finding.principle_id === "attention.weak-primary-cta")).toBe(false);

    const clipped = await reviewTarget({
      target: path.join(root, "clipped-actions/index.html"),
      outDir: path.resolve(".eyeline/test-clipped-actions"),
      deterministicOnly: true,
      viewport: { name: "compact", width: 800, height: 700 },
    });
    expect(clipped.findings.some((finding) => finding.principle_id === "layout.clipped-control")).toBe(true);

    const disabled = await reviewTarget({
      target: path.join(root, "disabled-contrast/index.html"),
      outDir: path.resolve(".eyeline/test-disabled-contrast"),
      deterministicOnly: true,
    });
    const contrast = disabled.findings.filter((finding) => finding.principle_id === "a11y.contrast.aa");
    expect(contrast.some((finding) => /Start/.test(finding.evidence))).toBe(false);

    const covered = await reviewTarget({
      target: path.join(root, "covered-nav/index.html"),
      outDir: path.resolve(".eyeline/test-covered-nav"),
      deterministicOnly: true,
      viewport: { name: "mobile", width: 390, height: 844 },
    });
    expect(covered.findings.some((finding) => finding.principle_id === "layout.occlusion" && /Filtered ANN|Grant expiry/.test(finding.evidence))).toBe(true);
  });
});
