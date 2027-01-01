import { describe, expect, it } from "vitest";
import { presetConfig } from "../../src/config/presets.js";
import { computeBalance } from "../../src/judgment/balance.js";
import { computeBrandCraft } from "../../src/judgment/brandCraft.js";
import { computeBrandPhysics } from "../../src/judgment/brandPhysics.js";
import { evaluateProductProfile, inferProductProfile } from "../../src/judgment/productProfile.js";
import { computeUncannyFeel } from "../../src/judgment/uncannyFeel.js";
import { computeClutter } from "../../src/judgment/clutter.js";
import { computeColorHarmony } from "../../src/judgment/colorHarmony.js";
import { computeCoupled } from "../../src/judgment/coupled.js";
import { computeFriction } from "../../src/judgment/friction.js";
import { computeGestalt } from "../../src/judgment/gestalt.js";
import { computeInteractionSafety } from "../../src/judgment/interactionSafety.js";
import { computeLattice } from "../../src/judgment/lattice.js";
import { computeMicroTypography } from "../../src/judgment/microTypography.js";
import { computeVisualGrabbing } from "../../src/judgment/visualGrabbing.js";
import {
  clusterCount,
  contrastFactor,
  fittsIndex,
  hickHymanBits,
  kendallInversions,
  latticeResidual,
  normalizeWeights,
  normalizedEntropy,
  shannonEntropy,
  typographicWeight,
} from "../../src/judgment/math.js";
import { runJudgment } from "../../src/judgment/run.js";
import { computeSalience } from "../../src/judgment/salience.js";
import { splitJudgment } from "../../src/judgment/split.js";
import { thresholdsFor } from "../../src/judgment/thresholds.js";
import { topologyFromGraph } from "../../src/judgment/topology.js";
import { computeTypography } from "../../src/judgment/typography.js";
import type { NavGraph } from "../../src/graph/types.js";
import { metrics, node, snapshot } from "./judgment-helpers.js";

describe("judgment math primitives", () => {
  it("normalizes Shannon entropy into [0, 1]", () => {
    expect(normalizedEntropy([1])).toBe(0);
    expect(normalizedEntropy([0.5, 0.5])).toBeCloseTo(1, 5);
    expect(shannonEntropy([0.5, 0.5])).toBeCloseTo(1, 5);
    expect(normalizeWeights([2, 2, 4])).toEqual([0.25, 0.25, 0.5]);
  });

  it("computes L1 lattice residual against 4px and 8px grids", () => {
    expect(latticeResidual(16, 8)).toBe(0);
    expect(latticeResidual(18, 8)).toBe(2);
    expect(latticeResidual(13, 8)).toBe(3);
    expect(latticeResidual(13, 4)).toBe(1);
  });

  it("counts alignment rail clusters and Kendall inversions", () => {
    expect(clusterCount([24, 25, 26, 80, 81], 2)).toBe(2);
    expect(kendallInversions([3, 1, 2], (a, b) => a - b)).toBe(2);
  });

  it("computes Hick-Hyman bits, Fitts index, and typographic weight", () => {
    expect(hickHymanBits(1)).toBeCloseTo(1, 5);
    expect(hickHymanBits(7)).toBeCloseTo(3, 5);
    expect(fittsIndex(100, 50)).toBeCloseTo(Math.log2(3), 5);
    const h1 = typographicWeight(32, 700, 1);
    const body = typographicWeight(16, 400, 1);
    expect(h1).toBeGreaterThan(body);
  });

  it("does not penalize uncertain contrast when scoring type weight", () => {
    expect(contrastFactor(null)).toBe(1);
    expect(contrastFactor(7)).toBeCloseTo(1, 5);
  });
});

describe("salience field and focal-point entropy", () => {
  it("gives a filled primary CTA a higher probability than a quiet sibling", () => {
    const page = snapshot([
      node({
        selector: "#primary",
        tag: "button",
        name: "Continue",
        interactive: true,
        primaryControl: true,
        chroma: 0.62,
        contrastRatio: 8,
        bbox: { x: 24, y: 80, width: 160, height: 40 },
      }),
      node({
        selector: "#quiet",
        tag: "button",
        name: "Cancel",
        interactive: true,
        chroma: 0.05,
        contrastRatio: 7,
        bbox: { x: 200, y: 80, width: 96, height: 40 },
      }),
    ]);
    const result = computeSalience(page, "landing", thresholdsFor("landing", 0));
    expect(result.controls[0]?.selector).toBe("#primary");
    expect(result.dominanceMargin).toBeGreaterThan(1.2);
    expect(result.entropyNorm).toBeGreaterThanOrEqual(0);
    expect(result.entropyNorm).toBeLessThanOrEqual(1);
    expect(result.competingTie).toBe(false);
  });

  it("detects a flat competing CTA tie", () => {
    const page = snapshot([
      node({
        selector: "#buy",
        tag: "button",
        name: "Buy now",
        interactive: true,
        primaryControl: true,
        chroma: 0.7,
        bbox: { x: 24, y: 80, width: 160, height: 44 },
      }),
      node({
        selector: "#trial",
        tag: "button",
        name: "Start trial",
        interactive: true,
        primaryControl: true,
        chroma: 0.68,
        bbox: { x: 200, y: 80, width: 160, height: 44 },
      }),
    ]);
    const result = computeSalience(page, "landing", thresholdsFor("landing", 0));
    expect(result.competingTie).toBe(true);
    expect(result.tiedActions).toEqual(expect.arrayContaining(["Buy now", "Start trial"]));
    expect(result.dominanceMargin).toBeLessThan(1.18);
  });
});

describe("coordinate lattice and alignment rails", () => {
  it("reports near-zero residual on an 8px craft grid", () => {
    const page = snapshot(
      [0, 1, 2, 3, 4, 5].map((index) =>
        node({
          selector: `#b${index}`,
          tag: "button",
          interactive: true,
          bbox: { x: 24, y: 24 + index * 48, width: 160, height: 32 },
        }),
      ),
    );
    const result = computeLattice(page, "landing");
    expect(result.gridPx).toBe(8);
    expect(result.residualNorm).toBeLessThan(0.2);
    expect(result.railCount).toBe(1);
  });

  it("reports high residual and fragmented rails on jittered coordinates", () => {
    const offsets = [13, 27, 41, 55, 19, 73, 37];
    const page = snapshot(
      offsets.map((x, index) =>
        node({
          selector: `#j${index}`,
          tag: "section",
          bbox: { x, y: 20 + index * 37, width: 220, height: 28 },
        }),
      ),
    );
    const result = computeLattice(page, "landing");
    expect(result.residualNorm).toBeGreaterThan(0.38);
    expect(result.railCount).toBeGreaterThan(3);
    expect(result.fragmentation).toBeGreaterThan(0.5);
  });
});

describe("typographic partial-order monotonicity", () => {
  it("keeps a monotonic H1 > H2 > body scale inversion-free", () => {
    const page = snapshot([
      node({ selector: "h1", tag: "h1", heading: true, fontSize: 32, fontWeight: 700, name: "Title" }),
      node({ selector: "h2", tag: "h2", heading: true, fontSize: 22, fontWeight: 600, name: "Section" }),
      node({ selector: "p", tag: "p", fontSize: 16, fontWeight: 400, name: "Body copy" }),
    ]);
    const result = computeTypography(page);
    expect(result.inversions).toBe(0);
  });

  it("counts Kendall inversions when H2 outweighs H1", () => {
    const page = snapshot([
      node({ selector: "h1", tag: "h1", heading: true, fontSize: 14, fontWeight: 400, name: "Title" }),
      node({ selector: "h2", tag: "h2", heading: true, fontSize: 28, fontWeight: 700, name: "Section" }),
      node({ selector: "p", tag: "p", fontSize: 16, fontWeight: 400, name: "Body copy" }),
    ]);
    const result = computeTypography(page);
    expect(result.inversions).toBeGreaterThanOrEqual(1);
    expect(result.inversionPairs.some((pair) => pair.higher === "H1" && pair.lower === "H2")).toBe(true);
  });
});

describe("information-theoretic interaction friction", () => {
  it("computes Hick-Hyman bits, Fitts index, chrome ratio, and form-field count", () => {
    const page = snapshot([
      node({
        selector: "#save",
        tag: "button",
        name: "Save",
        interactive: true,
        primaryControl: true,
        chroma: 0.5,
        inHeader: true,
        inMain: false,
        bbox: { x: 1200, y: 16, width: 28, height: 28 },
      }),
      ...Array.from({ length: 8 }, (_, index) =>
        node({
          selector: `#f${index}`,
          tag: "input",
          interactive: true,
          bbox: { x: 24, y: 80 + index * 40, width: 240, height: 32 },
        }),
      ),
      node({
        selector: "header",
        tag: "header",
        inHeader: true,
        inMain: false,
        bbox: { x: 0, y: 0, width: 1440, height: 220 },
      }),
      node({
        selector: "main",
        tag: "main",
        bbox: { x: 0, y: 220, width: 1440, height: 200 },
      }),
    ]);
    const result = computeFriction(page);
    expect(result.formFieldCount).toBe(8);
    expect(result.maxHickBits).toBeGreaterThan(0);
    expect(result.fittsIndex).not.toBeNull();
    expect(result.chromeToContent).toBeGreaterThan(0.5);
  });
});

describe("directed-graph topology", () => {
  it("computes sinks, dead ends, diameter, and primary-action depth", () => {
    const graph: NavGraph = {
      version: 1,
      entry: "home",
      updatedAt: "2027-01-01T00:00:00.000Z",
      nodes: {
        home: navNode("home", 0, true),
        billing: navNode("billing", 1, true),
        orphan: navNode("orphan", 2, false),
      },
      edges: [
        navEdge("home", "billing", "Billing"),
        navEdge("billing", "orphan", "Orphan"),
      ],
    };
    const result = topologyFromGraph(graph, "https://example.test/orphan");
    expect(result.graphPresent).toBe(true);
    expect(result.sinkCount).toBeGreaterThanOrEqual(1);
    expect(result.deadEndCount).toBe(1);
    expect(result.diameter).toBe(2);
    expect(result.primaryActionDepth).toBe(0);
    expect(result.currentDepth).toBe(2);
  });
});

describe("95/5 split", () => {
  it("puts mechanical inversions in objective_findings and competing CTAs in product_decisions", async () => {
    const config = presetConfig("linear-minimal");
    const page = snapshot(
      [
        node({ selector: "h1", tag: "h1", heading: true, fontSize: 14, fontWeight: 400, name: "Checkout" }),
        node({ selector: "h2", tag: "h2", heading: true, fontSize: 28, fontWeight: 700, name: "Payment" }),
        node({
          selector: "#buy",
          tag: "button",
          name: "Buy now",
          interactive: true,
          primaryControl: true,
          chroma: 0.7,
          bbox: { x: 24, y: 120, width: 160, height: 44 },
        }),
        node({
          selector: "#trial",
          tag: "button",
          name: "Start trial",
          interactive: true,
          primaryControl: true,
          chroma: 0.68,
          bbox: { x: 200, y: 120, width: 160, height: 44 },
        }),
      ],
      { archetypeHint: "form_flow", title: "Checkout form" },
    );
    const report = await runJudgment({
      snapshot: page,
      metrics: metrics(),
      config,
      persona: config.personas[0] ?? null,
      workflow: config.workflows[0] ?? null,
      viewportName: "desktop",
      existingFindings: [],
      cwd: "/tmp/eyeline-judgment-missing-graph",
    });
    expect(report.objective_findings.some((finding) => finding.principle_id === "judgment.type.inversion")).toBe(true);
    expect(report.product_decisions.some((decision) => decision.kind === "cta_priority")).toBe(true);
    expect(report.product_decisions[0]?.metric.value).toBeGreaterThan(0);
    expect(report.product_decisions[0]?.options.length).toBeGreaterThanOrEqual(2);
    expect(report.judgmentMs).toBeLessThan(250);
  });

  it("does not treat a dense dashboard type inversion as a product decision", () => {
    const config = presetConfig("saas-dashboard");
    const page = snapshot(
      [
        node({ selector: "h1", tag: "h1", heading: true, fontSize: 13, fontWeight: 400 }),
        node({ selector: "h2", tag: "h2", heading: true, fontSize: 24, fontWeight: 700 }),
      ],
      { archetypeHint: "app_dashboard" },
    );
    const thresholds = thresholdsFor("app_dashboard", 1);
    const split = splitJudgment({
      snapshot: page,
      metrics: metrics({ density: 0.3, whitespaceRatio: 0.5 }),
      config,
      persona: config.personas[0] ?? null,
      workflow: config.workflows[0] ?? null,
      viewportName: "desktop",
      archetype: "app_dashboard",
      navDepth: 1,
      thresholds,
      salience: computeSalience(page, "app_dashboard", thresholds),
      lattice: computeLattice(page, "app_dashboard"),
      typography: computeTypography(page),
      friction: computeFriction(page),
      topology: {
        graphPresent: false,
        nodeCount: 0,
        edgeCount: 0,
        sinkCount: 0,
        deadEndCount: 0,
        diameter: 0,
        primaryActionDepth: null,
        currentDepth: 1,
      },
      gestalt: computeGestalt(page),
      balance: computeBalance(page, "app_dashboard"),
      colorHarmony: computeColorHarmony(page),
      microTypography: computeMicroTypography(page, "app_dashboard"),
      clutter: computeClutter(page),
      interactionSafety: computeInteractionSafety(page, thresholds.destructiveGap),
      brandCraft: computeBrandCraft(page),
      visualGrabbing: computeVisualGrabbing(page),
      coupled: computeCoupled({
        salience: computeSalience(page, "app_dashboard", thresholds),
        typography: computeTypography(page),
        friction: computeFriction(page),
        gestalt: computeGestalt(page),
        clutter: computeClutter(page),
        interactionSafety: computeInteractionSafety(page, thresholds.destructiveGap),
        thresholds,
      }),
      uncannyFeel: computeUncannyFeel(page),
      brandPhysics: computeBrandPhysics(page),
      productProfile: evaluateProductProfile({
        snapshot: page,
        metrics: metrics({ density: 0.3, whitespaceRatio: 0.5 }),
        profile: inferProductProfile(page, metrics({ density: 0.3, whitespaceRatio: 0.5 })),
      }),
      existingFindings: [],
    });
    expect(split.objective_findings.some((finding) => finding.principle_id === "judgment.type.inversion")).toBe(true);
    expect(split.product_decisions.some((decision) => decision.kind === "cta_priority")).toBe(false);
  });
});

function navNode(id: string, depth: number, oriented: boolean) {
  return {
    id,
    url: `https://example.test/${id}`,
    trigger: depth === 0 ? null : id,
    depth,
    title: id,
    h1: id,
    dialogTitle: null,
    selectedTab: null,
    activeNav: oriented ? id : null,
    landmarks: [],
    primaryActions: [{ label: "Continue", selector: "#continue", role: "button" }],
    hierarchy: {
      h1Size: 24,
      h1Weight: 600,
      primaryCtaLabel: "Continue",
      primaryCtaProminence: 0.8,
      navChromeWeight: 0.2,
      navChromeSize: 14,
    },
    returnPaths: { breadcrumb: oriented, backControl: oriented, activeNav: oriented },
    visitedAt: "2027-01-01T00:00:00.000Z",
  };
}

function navEdge(from: string, to: string, label: string) {
  return {
    id: `${from}-${to}`,
    from,
    to,
    trigger: { label, selector: `#${label.toLowerCase()}`, role: "link" },
    latencyMs: 40,
    focusPreserved: true,
    returnPath: true,
    broken: false,
    error: null,
  };
}
