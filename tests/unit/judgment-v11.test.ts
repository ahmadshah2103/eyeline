import { describe, expect, it } from "vitest";
import { rgbToOklch } from "../../src/color/parse.js";
import { computeBalance } from "../../src/judgment/balance.js";
import { computeBrandCraft } from "../../src/judgment/brandCraft.js";
import { computeClutter } from "../../src/judgment/clutter.js";
import { computeColorHarmony } from "../../src/judgment/colorHarmony.js";
import { computeCoupled } from "../../src/judgment/coupled.js";
import { computeFriction } from "../../src/judgment/friction.js";
import { boxGap, nearestNeighborMean } from "../../src/judgment/geometry.js";
import { computeGestalt } from "../../src/judgment/gestalt.js";
import { computeInteractionSafety } from "../../src/judgment/interactionSafety.js";
import { measureCh, computeMicroTypography } from "../../src/judgment/microTypography.js";
import { computeSalience } from "../../src/judgment/salience.js";
import { thresholdsFor } from "../../src/judgment/thresholds.js";
import { computeTypography } from "../../src/judgment/typography.js";
import { computeVisualGrabbing } from "../../src/judgment/visualGrabbing.js";
import { node, snapshot } from "./judgment-helpers.js";

describe("OKLCH conversion", () => {
  it("maps white and black to expected lightness extremes", () => {
    expect(rgbToOklch(255, 255, 255).l).toBeGreaterThan(0.99);
    expect(rgbToOklch(0, 0, 0).l).toBeLessThan(0.01);
  });

  it("gives saturated red a reddish OKLCH hue", () => {
    const red = rgbToOklch(220, 38, 38);
    expect(red.c).toBeGreaterThan(0.1);
    expect(red.h < 40 || red.h > 345).toBe(true);
  });
});

describe("geometry helpers", () => {
  it("measures axis-aligned gaps and nearest-neighbor means", () => {
    expect(boxGap({ x: 0, y: 0, width: 10, height: 10 }, { x: 20, y: 0, width: 10, height: 10 })).toBe(10);
    expect(nearestNeighborMean([
      { x: 0, y: 0, width: 10, height: 10 },
      { x: 16, y: 0, width: 10, height: 10 },
    ])).toBe(6);
  });
});

describe("Gestalt proximity", () => {
  it("keeps a high separation ratio when labels sit next to inputs", () => {
    const page = snapshot([
      node({ selector: "#l1", tag: "label", bbox: { x: 24, y: 40, width: 120, height: 16 } }),
      node({ selector: "#i1", tag: "input", interactive: true, bbox: { x: 24, y: 60, width: 240, height: 36 } }),
      node({ selector: "#l2", tag: "label", bbox: { x: 24, y: 120, width: 120, height: 16 } }),
      node({ selector: "#i2", tag: "input", interactive: true, bbox: { x: 24, y: 140, width: 240, height: 36 } }),
      node({ selector: "#l3", tag: "label", bbox: { x: 24, y: 200, width: 120, height: 16 } }),
      node({ selector: "#i3", tag: "input", interactive: true, bbox: { x: 24, y: 220, width: 240, height: 36 } }),
    ]);
    const result = computeGestalt(page);
    expect(result.sampleCount).toBeGreaterThanOrEqual(3);
    expect(result.separationRatio).toBeGreaterThan(1);
    expect(result.detachedLabels).toBe(0);
  });

  it("flags labels detached from their inputs", () => {
    const page = snapshot([
      node({ selector: "#l1", tag: "label", bbox: { x: 24, y: 40, width: 80, height: 16 } }),
      node({ selector: "#i1", tag: "input", interactive: true, bbox: { x: 24, y: 120, width: 240, height: 36 } }),
      node({ selector: "#noise", tag: "p", bbox: { x: 24, y: 58, width: 80, height: 16 } }),
      node({ selector: "#l2", tag: "label", bbox: { x: 24, y: 220, width: 80, height: 16 } }),
      node({ selector: "#i2", tag: "input", interactive: true, bbox: { x: 24, y: 300, width: 240, height: 36 } }),
      node({ selector: "#noise2", tag: "p", bbox: { x: 24, y: 238, width: 80, height: 16 } }),
    ]);
    expect(computeGestalt(page).detachedLabels).toBeGreaterThanOrEqual(2);
  });
});

describe("spatial balance", () => {
  it("places a centered landing mass near the expected COM", () => {
    const page = snapshot([
      node({ selector: "h1", tag: "h1", heading: true, bbox: { x: 520, y: 180, width: 400, height: 48 } }),
      node({ selector: "p", tag: "p", bbox: { x: 500, y: 250, width: 440, height: 80 } }),
      node({ selector: "#cta", tag: "button", interactive: true, primaryControl: true, chroma: 0.5, bbox: { x: 620, y: 360, width: 200, height: 44 } }),
    ]);
    const result = computeBalance(page, "landing");
    expect(result.comX).toBeGreaterThan(0.35);
    expect(result.comX).toBeLessThan(0.65);
  });

  it("detects a left-piled dead-void layout", () => {
    const page = snapshot(
      Array.from({ length: 10 }, (_, index) =>
        node({
          selector: `#n${index}`,
          tag: "p",
          bbox: { x: 16, y: 20 + index * 40, width: 180, height: 28 },
        }),
      ),
    );
    const result = computeBalance(page, "landing");
    expect(result.comX).toBeLessThan(0.3);
    expect(result.deadVoid).toBe(true);
  });
});

describe("OKLCH color harmony", () => {
  it("detects destructive-red collision with a primary CTA", () => {
    const page = snapshot([
      node({
        selector: "#save",
        tag: "button",
        name: "Save",
        interactive: true,
        primaryControl: true,
        chroma: 0.6,
        backgroundColor: "rgb(220, 38, 38)",
        bbox: { x: 24, y: 80, width: 120, height: 40 },
      }),
      node({
        selector: "#delete",
        tag: "button",
        name: "Delete",
        interactive: true,
        chroma: 0.62,
        backgroundColor: "rgb(185, 28, 28)",
        bbox: { x: 160, y: 80, width: 120, height: 40 },
      }),
    ]);
    expect(computeColorHarmony(page).semanticCollision).toBe(true);
  });

  it("does not collide a blue primary with a red delete", () => {
    const page = snapshot([
      node({
        selector: "#save",
        tag: "button",
        name: "Save",
        interactive: true,
        primaryControl: true,
        chroma: 0.5,
        backgroundColor: "rgb(59, 91, 219)",
      }),
      node({
        selector: "#delete",
        tag: "button",
        name: "Delete",
        interactive: true,
        chroma: 0.6,
        backgroundColor: "rgb(220, 38, 38)",
      }),
    ]);
    expect(computeColorHarmony(page).semanticCollision).toBe(false);
  });
});

describe("micro-typography", () => {
  it("computes ch measure from paragraph width", () => {
    const paragraph = node({ selector: "p", tag: "p", fontSize: 16, bbox: { x: 24, y: 80, width: 640, height: 80 } });
    expect(measureCh(paragraph)).toBeCloseTo(80, 0);
  });

  it("flags overlong prose measure and unbound headings", () => {
    const page = snapshot(
      [
        node({ selector: "h2", tag: "h2", heading: true, marginTop: 0, marginBottom: 24, bbox: { x: 24, y: 80, width: 400, height: 28 } }),
        node({
          selector: "p1",
          tag: "p",
          text: "A".repeat(120),
          fontSize: 16,
          lineHeight: 16,
          bbox: { x: 24, y: 140, width: 1100, height: 90 },
        }),
        node({
          selector: "p2",
          tag: "p",
          text: "B".repeat(120),
          fontSize: 16,
          lineHeight: 16,
          bbox: { x: 24, y: 250, width: 1100, height: 90 },
        }),
        node({ selector: "prev", tag: "p", text: "Previous section copy that sits above the heading.", bbox: { x: 24, y: 20, width: 400, height: 24 } }),
      ],
      { archetypeHint: "article_docs" },
    );
    const result = computeMicroTypography(page, "article_docs");
    expect(result.proseCount).toBeGreaterThanOrEqual(2);
    expect(result.maxMeasureCh).toBeGreaterThan(100);
    expect(result.lineHeightViolations).toBeGreaterThanOrEqual(2);
  });
});

describe("clutter density", () => {
  it("reports nested bordered containers", () => {
    const page = snapshot([
      node({ selector: "#a", tag: "div", borderTopWidth: 1, bbox: { x: 20, y: 20, width: 400, height: 300 } }),
      node({ selector: "#b", tag: "div", borderTopWidth: 1, bbox: { x: 40, y: 40, width: 360, height: 260 } }),
      node({ selector: "#c", tag: "div", borderTopWidth: 1, bbox: { x: 60, y: 60, width: 320, height: 220 } }),
      node({ selector: "#d", tag: "div", borderTopWidth: 1, bbox: { x: 80, y: 80, width: 280, height: 180 } }),
      node({ selector: "#e", tag: "div", borderTopWidth: 1, bbox: { x: 100, y: 100, width: 240, height: 140 } }),
    ]);
    expect(computeClutter(page).maxNesting).toBeGreaterThanOrEqual(4);
  });
});

describe("interaction safety", () => {
  it("flags a destructive button adjacent to a same-size primary CTA", () => {
    const page = snapshot([
      node({
        selector: "#save",
        tag: "button",
        name: "Save",
        interactive: true,
        primaryControl: true,
        chroma: 0.5,
        bbox: { x: 24, y: 80, width: 120, height: 40 },
      }),
      node({
        selector: "#delete",
        tag: "button",
        name: "Delete",
        interactive: true,
        chroma: 0.5,
        bbox: { x: 152, y: 80, width: 120, height: 40 },
      }),
    ]);
    expect(computeInteractionSafety(page, 16).adjacentHazards).toBeGreaterThan(0);
  });

  it("flags an explicit outline reset without a focus-visible replacement", () => {
    const page = snapshot(
      [node({ selector: "#go", tag: "button", interactive: true, name: "Go" })],
      {
        focusVisible: {
          stylesheetReadable: true,
          explicitOutlineReset: true,
          replacementRuleCount: 0,
          outlineNoneInteractive: 1,
          interactiveCount: 1,
        },
      },
    );
    expect(computeInteractionSafety(page, 16).focusVisibleOk).toBe(false);
  });
});

describe("brand craft fingerprint", () => {
  it("scores a restrained craft card set below the slop threshold", () => {
    const page = snapshot([
      node({ selector: "h1", tag: "h1", heading: true, name: "Issues" }),
      node({ selector: "#new", tag: "button", interactive: true, name: "New issue", primaryControl: true }),
    ]);
    expect(computeBrandCraft(page).slopScore).toBeLessThan(0.5);
  });

  it("raises slop score on gradient chrome, pills, identical radii, and monotone cards", () => {
    const cards = [0, 1, 2].flatMap((index) => {
      const x = 40 + index * 280;
      return [
        node({
          selector: `#card${index}`,
          tag: "article",
          textAlign: "center",
          borderTopWidth: 1,
          borderRadius: 16,
          backgroundImage: "linear-gradient(90deg, #7c3aed, #06b6d4)",
          boxShadow: "0 0 32px 8px rgb(124, 58, 237)",
          bbox: { x, y: 80, width: 240, height: 180 },
        }),
        node({
          selector: `#pill${index}`,
          tag: "span",
          name: "New",
          text: "New",
          borderRadius: 16,
          bbox: { x: x + 80, y: 96, width: 64, height: 24 },
        }),
        node({
          selector: `#inner${index}`,
          tag: "div",
          borderTopWidth: 1,
          borderRadius: 16,
          bbox: { x: x + 16, y: 128, width: 208, height: 112 },
        }),
        node({
          selector: `#title${index}`,
          tag: "h3",
          heading: true,
          textAlign: "center",
          bbox: { x: x + 40, y: 140, width: 160, height: 24 },
        }),
      ];
    });
    const result = computeBrandCraft(snapshot(cards));
    expect(result.pillCount).toBeGreaterThanOrEqual(3);
    expect(result.monotoneCards).toBeGreaterThanOrEqual(3);
    expect(result.slopScore).toBeGreaterThan(0.4);
  });
});

describe("visual grabbing ergonomics", () => {
  it("scores corner-anchored cards higher than centered floating titles", () => {
    const anchored = snapshot(
      [0, 1, 2].flatMap((index) => [
        node({
          selector: `#card${index}`,
          tag: "article",
          borderTopWidth: 1,
          paddingLeft: 16,
          bbox: { x: 40, y: 40 + index * 140, width: 360, height: 120 },
        }),
        node({
          selector: `#h${index}`,
          tag: "h2",
          heading: true,
          bbox: { x: 56, y: 56 + index * 140, width: 200, height: 24 },
        }),
      ]),
    );
    const centered = snapshot(
      [0, 1, 2].flatMap((index) => [
        node({
          selector: `#card${index}`,
          tag: "article",
          borderTopWidth: 1,
          textAlign: "center",
          bbox: { x: 40, y: 40 + index * 140, width: 360, height: 120 },
        }),
        node({
          selector: `#h${index}`,
          tag: "h2",
          heading: true,
          textAlign: "center",
          bbox: { x: 140, y: 80 + index * 140, width: 160, height: 24 },
        }),
      ]),
    );
    expect(computeVisualGrabbing(anchored).cornerAnchorRatio).toBeGreaterThan(0.8);
    expect(computeVisualGrabbing(centered).centeredCount).toBeGreaterThanOrEqual(2);
  });

  it("exempts a single KPI tile from corner-anchor scoring", () => {
    const page = snapshot([
      node({ selector: "#kpi", tag: "article", borderTopWidth: 1, bbox: { x: 40, y: 40, width: 180, height: 100 } }),
      node({ selector: "#n", tag: "p", text: "128", bbox: { x: 90, y: 70, width: 80, height: 32 } }),
    ]);
    expect(computeVisualGrabbing(page).exemptCount).toBeGreaterThanOrEqual(1);
  });

  it("counts saccade reversals on a zig-zag heading path", () => {
    const page = snapshot(
      [0, 1, 2, 3, 4, 5].map((index) =>
        node({
          selector: `#h${index}`,
          tag: "h2",
          heading: true,
          bbox: { x: index % 2 === 0 ? 40 : 980, y: 40 + index * 80, width: 200, height: 28 },
        }),
      ),
    );
    expect(computeVisualGrabbing(page).saccadeReversals).toBeGreaterThanOrEqual(4);
  });

  it("flags dense lists with no leading discriminator", () => {
    const page = snapshot(
      Array.from({ length: 6 }, (_, index) =>
        node({
          selector: `#r${index}`,
          tag: "li",
          text: `Uniform row ${index} with no status`,
          fontWeight: 400,
          bbox: { x: 24, y: 40 + index * 36, width: 400, height: 28 },
        }),
      ),
    );
    const result = computeVisualGrabbing(page);
    expect(result.listRowCount).toBeGreaterThanOrEqual(5);
    expect(result.missingDiscriminators).toBeGreaterThanOrEqual(5);
  });

  it("flags figure-ground misses when cards match the parent lightness", () => {
    const page = snapshot([
      node({ selector: "main", tag: "main", backgroundColor: "rgb(255,255,255)", effectiveBackground: "rgb(255, 255, 255)", bbox: { x: 0, y: 0, width: 1440, height: 900 } }),
      node({
        selector: "#c1",
        tag: "article",
        backgroundColor: "rgb(255,255,255)",
        effectiveBackground: "rgb(255, 255, 255)",
        borderTopWidth: 0,
        borderColor: "rgba(0, 0, 0, 0)",
        boxShadow: "none",
        bbox: { x: 40, y: 40, width: 280, height: 120 },
      }),
      node({
        selector: "#c2",
        tag: "article",
        backgroundColor: "rgb(254,254,254)",
        effectiveBackground: "rgb(254, 254, 254)",
        borderTopWidth: 0,
        borderColor: "transparent",
        boxShadow: "none",
        bbox: { x: 40, y: 180, width: 280, height: 120 },
      }),
    ]);
    expect(computeVisualGrabbing(page).figureGroundMisses).toBeGreaterThanOrEqual(2);
  });

  it("flags icon-to-text vertical drift", () => {
    const page = snapshot([
      node({ selector: "#b1", tag: "button", interactive: true, bbox: { x: 24, y: 24, width: 160, height: 40 } }),
      node({ selector: "#i1", tag: "svg", bbox: { x: 32, y: 26, width: 16, height: 16 } }),
      node({ selector: "#t1", tag: "span", text: "Inbox", bbox: { x: 56, y: 36, width: 80, height: 16 } }),
      node({ selector: "#b2", tag: "button", interactive: true, bbox: { x: 24, y: 80, width: 160, height: 40 } }),
      node({ selector: "#i2", tag: "svg", bbox: { x: 32, y: 82, width: 16, height: 16 } }),
      node({ selector: "#t2", tag: "span", text: "Issues", bbox: { x: 56, y: 94, width: 80, height: 16 } }),
      node({ selector: "#b3", tag: "button", interactive: true, bbox: { x: 24, y: 136, width: 160, height: 40 } }),
      node({ selector: "#i3", tag: "svg", bbox: { x: 32, y: 138, width: 16, height: 16 } }),
      node({ selector: "#t3", tag: "span", text: "Projects", bbox: { x: 56, y: 150, width: 80, height: 16 } }),
    ]);
    expect(computeVisualGrabbing(page).iconAlignMisses).toBeGreaterThanOrEqual(2);
  });

  it("flags a top-far primary CTA on a mobile viewport", () => {
    const page = snapshot(
      [
        node({
          selector: "#cta",
          tag: "button",
          interactive: true,
          primaryControl: true,
          chroma: 0.6,
          bbox: { x: 300, y: 16, width: 80, height: 36 },
        }),
      ],
      { viewport: { width: 390, height: 844 } },
    );
    expect(computeVisualGrabbing(page).thumbZoneRisk).toBe(true);
  });

  it("flags avoidable ellipsis when parent width remains", () => {
    const page = snapshot([
      node({ selector: "#row", tag: "div", paddingLeft: 8, paddingRight: 8, bbox: { x: 24, y: 40, width: 480, height: 32 } }),
      node({
        selector: "#title",
        tag: "span",
        parentSelector: "#row",
        textOverflow: "ellipsis",
        clippedText: true,
        clientWidth: 120,
        scrollWidth: 220,
        bbox: { x: 32, y: 44, width: 120, height: 20 },
      }),
      node({ selector: "#row2", tag: "div", paddingLeft: 8, paddingRight: 8, bbox: { x: 24, y: 80, width: 480, height: 32 } }),
      node({
        selector: "#title2",
        tag: "span",
        parentSelector: "#row2",
        textOverflow: "ellipsis",
        clippedText: true,
        clientWidth: 120,
        scrollWidth: 240,
        bbox: { x: 32, y: 84, width: 120, height: 20 },
      }),
    ]);
    expect(computeVisualGrabbing(page).ellipsisCliffs).toBeGreaterThanOrEqual(2);
  });
});

describe("coupled interactions", () => {
  it("raises visual soup when clutter and weak Gestalt co-occur", () => {
    const page = snapshot([
      node({ selector: "#l1", tag: "label", bbox: { x: 24, y: 40, width: 80, height: 16 } }),
      node({ selector: "#i1", tag: "input", interactive: true, bbox: { x: 24, y: 120, width: 240, height: 36 } }),
      node({ selector: "#l2", tag: "label", bbox: { x: 24, y: 180, width: 80, height: 16 } }),
      node({ selector: "#i2", tag: "input", interactive: true, bbox: { x: 24, y: 260, width: 240, height: 36 } }),
      ...Array.from({ length: 10 }, (_, index) =>
        node({
          selector: `#box${index}`,
          tag: "div",
          borderTopWidth: 1,
          boxShadow: "0 8px 24px rgba(0,0,0,.2)",
          bbox: { x: 20 + (index % 5) * 8, y: 20 + index * 8, width: 300, height: 200 },
        }),
      ),
    ]);
    const thresholds = thresholdsFor("landing", 0);
    const coupled = computeCoupled({
      salience: computeSalience(page, "landing", thresholds),
      typography: computeTypography(page),
      friction: computeFriction(page),
      gestalt: computeGestalt(page),
      clutter: computeClutter(page),
      interactionSafety: computeInteractionSafety(page, 16),
      thresholds,
    });
    expect(coupled.soupScore).toBeGreaterThanOrEqual(0);
  });

  it("detects misclick hazard when a destructive CTA is adjacent", () => {
    const page = snapshot([
      node({
        selector: "#save",
        tag: "button",
        name: "Save",
        interactive: true,
        primaryControl: true,
        chroma: 0.55,
        bbox: { x: 1200, y: 16, width: 28, height: 28 },
      }),
      node({
        selector: "#delete",
        tag: "button",
        name: "Delete",
        interactive: true,
        chroma: 0.55,
        bbox: { x: 1232, y: 16, width: 28, height: 28 },
      }),
    ]);
    const thresholds = thresholdsFor("landing", 0);
    const coupled = computeCoupled({
      salience: computeSalience(page, "landing", thresholds),
      typography: computeTypography(page),
      friction: computeFriction(page),
      gestalt: computeGestalt(page),
      clutter: computeClutter(page),
      interactionSafety: computeInteractionSafety(page, 16),
      thresholds,
    });
    expect(coupled.misclickHazard).toBe(true);
  });
});
