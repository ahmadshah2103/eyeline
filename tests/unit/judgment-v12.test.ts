import { mkdtemp, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { loadConfig } from "../../src/config/load.js";
import { computeBrandPhysics, relativeY, simulateCvd } from "../../src/judgment/brandPhysics.js";
import { evaluateProductProfile, inferProductProfile, loadProductProfile, lockSnippet } from "../../src/judgment/productProfile.js";
import { computeUncannyFeel } from "../../src/judgment/uncannyFeel.js";
import { metrics, node, snapshot } from "./judgment-helpers.js";

describe("uncanny feel", () => {
  it("flags a false bottom when a major section ends on the fold with no peek", () => {
    const page = snapshot(
      [
        node({ selector: "header", tag: "header", bbox: { x: 0, y: 0, width: 1440, height: 64 } }),
        node({ selector: "section.hero", tag: "section", bbox: { x: 0, y: 64, width: 1440, height: 836 } }),
      ],
      { documentSize: { width: 1440, height: 1800 }, viewport: { width: 1440, height: 900 } },
    );
    const result = computeUncannyFeel(page);
    expect(result.falseBottom).toBe(true);
    expect(result.peekCount).toBe(0);
  });

  it("does not flag a false bottom when content peeks across the fold", () => {
    const page = snapshot(
      [
        node({ selector: "section.hero", tag: "section", bbox: { x: 0, y: 0, width: 1440, height: 820 } }),
        node({ selector: "article.peek", tag: "article", bbox: { x: 80, y: 860, width: 400, height: 120 } }),
      ],
      { documentSize: { width: 1440, height: 1800 }, viewport: { width: 1440, height: 900 } },
    );
    expect(computeUncannyFeel(page).falseBottom).toBe(false);
    expect(computeUncannyFeel(page).peekCount).toBeGreaterThan(0);
  });

  it("flags prison-bar borders that out-contrast metadata text", () => {
    const page = snapshot([
      node({
        selector: "#card",
        tag: "article",
        backgroundColor: "rgb(255,255,255)",
        effectiveBackground: "rgb(255,255,255)",
        borderColor: "rgb(20,20,20)",
        borderTopWidth: 2,
        bbox: { x: 40, y: 40, width: 320, height: 160 },
      }),
      node({
        selector: "#meta",
        tag: "p",
        text: "Updated yesterday",
        name: "muted meta",
        color: "rgb(170,170,170)",
        fontSize: 12,
        contrastRatio: 2.2,
        bbox: { x: 56, y: 150, width: 140, height: 16 },
      }),
    ]);
    expect(computeUncannyFeel(page).prisonBarCount).toBeGreaterThan(0);
  });

  it("keeps quiet hairline borders when metadata text is louder", () => {
    const page = snapshot([
      node({
        selector: "#card",
        tag: "article",
        backgroundColor: "rgb(255,255,255)",
        effectiveBackground: "rgb(255,255,255)",
        borderColor: "rgb(230,231,233)",
        borderTopWidth: 1,
        bbox: { x: 40, y: 40, width: 320, height: 160 },
      }),
      node({
        selector: "#meta",
        tag: "p",
        text: "Updated yesterday",
        color: "rgb(92,95,102)",
        fontSize: 12,
        bbox: { x: 56, y: 150, width: 140, height: 16 },
      }),
    ]);
    expect(computeUncannyFeel(page).prisonBarCount).toBe(0);
  });

  it("flags inside-out spacing when card padding exceeds sibling gap", () => {
    const page = snapshot([
      node({
        selector: "#a",
        tag: "article",
        paddingTop: 32,
        paddingLeft: 32,
        paddingRight: 32,
        paddingBottom: 32,
        borderTopWidth: 1,
        bbox: { x: 40, y: 40, width: 240, height: 140 },
      }),
      node({
        selector: "#b",
        tag: "article",
        paddingTop: 32,
        paddingLeft: 32,
        paddingRight: 32,
        paddingBottom: 32,
        borderTopWidth: 1,
        bbox: { x: 296, y: 40, width: 240, height: 140 },
      }),
    ]);
    const result = computeUncannyFeel(page);
    expect(result.spacingInversionCount).toBeGreaterThan(0);
    expect(result.innerPad).toBeGreaterThan(result.outerGap * 1.25);
  });

  it("flags a static badge that copies button chrome", () => {
    const page = snapshot([
      node({
        selector: "#save",
        tag: "button",
        interactive: true,
        primaryControl: true,
        backgroundColor: "rgb(59,91,219)",
        borderColor: "rgb(59,91,219)",
        borderTopWidth: 0,
        borderRadius: 16,
        bbox: { x: 40, y: 40, width: 96, height: 32 },
      }),
      node({
        selector: "#beta",
        tag: "span",
        name: "badge beta",
        text: "Beta",
        interactive: false,
        clickable: false,
        backgroundColor: "rgb(59,91,219)",
        borderColor: "rgb(59,91,219)",
        borderTopWidth: 0,
        borderRadius: 16,
        bbox: { x: 160, y: 40, width: 64, height: 28 },
      }),
    ]);
    expect(computeUncannyFeel(page).falseAffordanceCount).toBeGreaterThan(0);
  });

  it("flags a clickable card with no visual cue", () => {
    const page = snapshot([
      node({
        selector: "#row",
        tag: "article",
        clickable: true,
        cursor: "pointer",
        interactive: false,
        borderTopWidth: 0,
        borderColor: "transparent",
        textDecorationLine: "none",
        hoverVisualDelta: false,
        bbox: { x: 40, y: 80, width: 420, height: 72 },
      }),
    ]);
    expect(computeUncannyFeel(page).invisibleAffordanceCount).toBeGreaterThan(0);
  });

  it("flags hover font-weight jitter of at least 1px", () => {
    const page = snapshot([
      node({
        selector: "#nav-docs",
        tag: "a",
        interactive: true,
        inNav: true,
        fontWeight: 400,
        hoverFontWeight: 700,
        hoverWidthDelta: 2.4,
        bbox: { x: 40, y: 16, width: 64, height: 24 },
      }),
    ]);
    expect(computeUncannyFeel(page).hoverJitterCount).toBe(1);
  });

  it("flags a headline orphan on the last wrapped line", () => {
    const page = snapshot([
      node({
        selector: "h1",
        tag: "h1",
        heading: true,
        text: "Ship calmer interfaces for every operator",
        wordCount: 6,
        lineCount: 2,
        lastLineWidth: 28,
        prevLineWidth: 280,
        lastLineWords: 1,
        fontSize: 40,
        bbox: { x: 80, y: 80, width: 300, height: 96 },
      }),
    ]);
    expect(computeUncannyFeel(page).headlineOrphanCount).toBe(1);
  });

  it("flags a nested scroll trap without a visible boundary", () => {
    const page = snapshot(
      [
        node({
          selector: "#feed",
          tag: "section",
          overflowY: "auto",
          clientHeight: 240,
          scrollHeight: 900,
          borderTopWidth: 0,
          borderColor: "transparent",
          boxShadow: "none",
          bbox: { x: 40, y: 80, width: 480, height: 240 },
        }),
      ],
      { documentSize: { width: 1440, height: 1800 }, viewport: { width: 1440, height: 900 } },
    );
    expect(computeUncannyFeel(page).nestedScrollTrapCount).toBe(1);
  });
});

describe("brand physics", () => {
  it("computes the requested Y luminance weights", () => {
    expect(relativeY({ r: 255, g: 255, b: 255, a: 1 })).toBeCloseTo(1, 5);
    expect(relativeY({ r: 0, g: 0, b: 0, a: 1 })).toBeCloseTo(0, 5);
  });

  it("moves saturated green toward a deuteranope confusion line", () => {
    const green = { r: 22, g: 163, b: 74, a: 1 };
    const simulated = simulateCvd(green, "deuteranopia");
    expect(simulated.g).toBeLessThan(green.g + 40);
  });

  it("flags a green primary CTA that collides with success green", () => {
    const page = snapshot([
      node({
        selector: "#save",
        tag: "button",
        name: "Save",
        interactive: true,
        primaryControl: true,
        backgroundColor: "rgb(22,163,74)",
        color: "rgb(255,255,255)",
        chroma: 0.5,
        bbox: { x: 40, y: 40, width: 120, height: 40 },
      }),
      node({
        selector: "#ok",
        tag: "span",
        name: "success",
        text: "Success",
        backgroundColor: "rgb(21,128,61)",
        bbox: { x: 180, y: 48, width: 72, height: 24 },
      }),
    ]);
    expect(computeBrandPhysics(page).channelCollision).toBe(true);
  });

  it("flags secondary chroma that destroys primary pop-out", () => {
    const page = snapshot([
      node({
        selector: "#primary",
        tag: "button",
        interactive: true,
        primaryControl: true,
        backgroundColor: "rgb(59,91,219)",
        bbox: { x: 40, y: 40, width: 120, height: 40 },
      }),
      node({
        selector: "#alt-a",
        tag: "button",
        interactive: true,
        backgroundColor: "rgb(219,39,119)",
        bbox: { x: 180, y: 40, width: 120, height: 40 },
      }),
      node({
        selector: "#alt-b",
        tag: "button",
        interactive: true,
        backgroundColor: "rgb(234,88,12)",
        bbox: { x: 320, y: 40, width: 120, height: 40 },
      }),
    ]);
    expect(computeBrandPhysics(page).popOutFails).toBe(true);
  });

  it("flags a dark card that is darker than its parent surface", () => {
    const page = snapshot([
      node({
        selector: "body",
        tag: "body",
        backgroundColor: "rgb(18,18,20)",
        effectiveBackground: "rgb(18,18,20)",
        bbox: { x: 0, y: 0, width: 1440, height: 900 },
      }),
      node({
        selector: "#card",
        tag: "article",
        backgroundColor: "rgb(8,8,10)",
        effectiveBackground: "rgb(8,8,10)",
        boxShadow: "0 8px 24px rgba(0,0,0,0.6)",
        bbox: { x: 80, y: 80, width: 320, height: 180 },
      }),
    ]);
    const result = computeBrandPhysics(page);
    expect(result.darkTheme).toBe(true);
    expect(result.elevationViolations).toBeGreaterThan(0);
  });

  it("notes halation for long pure-white prose on pure black", () => {
    const words = Array.from({ length: 90 }, (_, index) => `word${index}`).join(" ");
    const page = snapshot([
      node({
        selector: "body",
        tag: "body",
        backgroundColor: "rgb(0,0,0)",
        effectiveBackground: "rgb(0,0,0)",
        bbox: { x: 0, y: 0, width: 1440, height: 900 },
      }),
      node({
        selector: "p",
        tag: "p",
        text: words,
        wordCount: 90,
        color: "rgb(255,255,255)",
        backgroundColor: "rgb(0,0,0)",
        effectiveBackground: "rgb(0,0,0)",
        bbox: { x: 80, y: 80, width: 640, height: 240 },
      }),
    ]);
    expect(computeBrandPhysics(page).halation).toBe(true);
  });
});

describe("product profile lifecycle", () => {
  it("infers an unlocked vector from the measured screen", () => {
    const page = snapshot([
      node({
        selector: "#save",
        tag: "button",
        name: "Save changes",
        interactive: true,
        primaryControl: true,
        backgroundColor: "rgb(59,91,219)",
        borderRadius: 6,
        bbox: { x: 40, y: 40, width: 140, height: 40 },
      }),
    ]);
    const profile = inferProductProfile(page, metrics());
    expect(profile.inferred).toBe(true);
    expect(profile.locked).toEqual([]);
    expect(profile.primaryCtaGoal).toContain("Save");
  });

  it("emits a one-line lock snippet", () => {
    const snippet = lockSnippet("radiusFamily", {
      audience: "expert",
      density: "compact",
      radiusFamily: "sharp",
      brandHue: 250,
      primaryCtaGoal: "New issue",
      locked: [],
      inferred: true,
    });
    expect(snippet).toContain("radiusFamily");
    expect(snippet).toContain("locked");
  });

  it("flags radius drift against a locked sharp family", () => {
    const page = snapshot([
      node({
        selector: "#card",
        tag: "article",
        borderRadius: 24,
        bbox: { x: 40, y: 40, width: 280, height: 160 },
      }),
      node({
        selector: "#save",
        tag: "button",
        interactive: true,
        primaryControl: true,
        borderRadius: 24,
        bbox: { x: 40, y: 220, width: 120, height: 40 },
      }),
    ]);
    const result = evaluateProductProfile({
      snapshot: page,
      metrics: metrics(),
      profile: {
        audience: "expert",
        density: "compact",
        radiusFamily: "sharp",
        brandHue: 250,
        primaryCtaGoal: "Save",
        locked: ["radiusFamily"],
        inferred: false,
      },
    });
    expect(result.drifts.some((drift) => drift.key === "radiusFamily")).toBe(true);
  });

  it("flags a locked vivid-green brand hue that collides with success", () => {
    const page = snapshot([
      node({
        selector: "#ok",
        tag: "span",
        name: "success",
        text: "Success",
        backgroundColor: "rgb(22,163,74)",
        bbox: { x: 40, y: 40, width: 80, height: 24 },
      }),
    ]);
    const result = evaluateProductProfile({
      snapshot: page,
      metrics: metrics(),
      profile: {
        audience: "mixed",
        density: "comfortable",
        radiusFamily: "soft",
        brandHue: 145,
        primaryCtaGoal: "Save",
        locked: ["brandHue"],
        inferred: false,
      },
    });
    expect(result.conflicts.some((conflict) => conflict.key === "brandHue")).toBe(true);
  });

  it("does not flag same-hue secondary brand CTAs as a pop-out failure", () => {
    const page = snapshot([
      node({
        selector: "#primary",
        tag: "button",
        interactive: true,
        primaryControl: true,
        backgroundColor: "rgb(99,91,255)",
        bbox: { x: 40, y: 40, width: 140, height: 44 },
      }),
      node({
        selector: "#secondary",
        tag: "a",
        interactive: true,
        backgroundColor: "rgb(99,91,255)",
        bbox: { x: 196, y: 40, width: 140, height: 44 },
      }),
      node({
        selector: "#tertiary",
        tag: "a",
        interactive: true,
        backgroundColor: "rgb(88,80,236)",
        bbox: { x: 352, y: 40, width: 140, height: 44 },
      }),
    ]);
    expect(computeBrandPhysics(page).popOutFails).toBe(false);
  });

  it("ignores nested scrollers that belong to an aside landmark", () => {
    const page = snapshot(
      [
        node({
          selector: "main > aside > div",
          tag: "div",
          parentSelector: "main > aside",
          overflowY: "auto",
          clientHeight: 240,
          scrollHeight: 900,
          borderTopWidth: 0,
          borderColor: "transparent",
          bbox: { x: 1100, y: 80, width: 280, height: 240 },
        }),
      ],
      { documentSize: { width: 1440, height: 1800 } },
    );
    expect(computeUncannyFeel(page).nestedScrollTrapCount).toBe(0);
  });

  it("does not treat descendant icons of links as invisible affordances", () => {
    const page = snapshot([
      node({
        selector: "a > div > svg",
        tag: "svg",
        parentSelector: "a > div",
        clickable: true,
        cursor: "pointer",
        bbox: { x: 40, y: 80, width: 240, height: 64 },
      }),
    ]);
    expect(computeUncannyFeel(page).invisibleAffordanceCount).toBe(0);
  });

  it("keeps a short page from looking like a false bottom", () => {
    const page = snapshot(
      [node({ selector: "section", tag: "section", bbox: { x: 0, y: 0, width: 1440, height: 900 } })],
      { documentSize: { width: 1440, height: 900 } },
    );
    expect(computeUncannyFeel(page).falseBottom).toBe(false);
  });

  it("records unlocked product decisions with lock snippets", async () => {
    const { runJudgment } = await import("../../src/judgment/run.js");
    const { presetConfig } = await import("../../src/config/presets.js");
    const page = snapshot([
      node({
        selector: "#save",
        tag: "button",
        name: "Save",
        interactive: true,
        primaryControl: true,
        backgroundColor: "rgb(59,91,219)",
        bbox: { x: 40, y: 40, width: 120, height: 40 },
      }),
    ]);
    const config = presetConfig("linear-minimal");
    const report = await runJudgment({
      snapshot: page,
      metrics: metrics(),
      config,
      persona: config.personas[0] ?? null,
      workflow: config.workflows[0] ?? null,
      viewportName: "desktop",
      existingFindings: [],
      cwd: "/tmp/eyeline-v12-unlocked",
    });
    const unlocked = report.product_decisions.filter((decision) => decision.lock_snippet);
    expect(unlocked.length).toBeGreaterThanOrEqual(5);
    expect(unlocked[0]?.options.length).toBeGreaterThanOrEqual(2);
  });

  it("flags primary CTA drift against a locked goal", () => {
    const page = snapshot([
      node({
        selector: "#other",
        tag: "button",
        name: "Export CSV",
        interactive: true,
        primaryControl: true,
        chroma: 0.6,
        bbox: { x: 40, y: 40, width: 160, height: 44 },
      }),
    ]);
    const result = evaluateProductProfile({
      snapshot: page,
      metrics: metrics(),
      profile: {
        audience: "mixed",
        density: "comfortable",
        radiusFamily: "soft",
        brandHue: 250,
        primaryCtaGoal: "New issue",
        locked: ["primaryCtaGoal"],
        inferred: false,
      },
    });
    expect(result.drifts.some((drift) => drift.key === "primaryCtaGoal")).toBe(true);
  });

  it("loads a product vector from eyeline.config.json without treating it as the YAML constitution", async () => {
    const cwd = await mkdtemp(path.join(os.tmpdir(), "eyeline-product-"));
    await writeFile(
      path.join(cwd, "eyeline.config.json"),
      JSON.stringify({
        audience: "expert",
        density: "compact",
        radiusFamily: "sharp",
        brandHue: 250,
        primaryCtaGoal: "New issue",
        locked: ["radiusFamily", "primaryCtaGoal"],
      }),
      "utf8",
    );
    const loaded = await loadConfig({ cwd });
    expect(loaded.configPath).toBeNull();
    const profile = await loadProductProfile(cwd);
    expect(profile?.radiusFamily).toBe("sharp");
    expect(profile?.locked).toContain("radiusFamily");
  });
});
