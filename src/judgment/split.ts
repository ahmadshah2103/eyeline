import { attachGuidance } from "../guidance/options.js";
import type { Finding, PageArchetype, PageMetrics, PageSnapshot, Persona, UxConfig, Workflow } from "../types.js";
import type { ProductDecision } from "../types.js";
import type {
  BalanceInvariant,
  BrandCraftInvariant,
  ClutterInvariant,
  ColorHarmonyInvariant,
  CoupledInvariant,
  FrictionInvariant,
  GestaltInvariant,
  InteractionSafetyInvariant,
  JudgmentThresholds,
  LatticeInvariant,
  MicroTypographyInvariant,
  SalienceInvariant,
  TopologyInvariant,
  TypographyInvariant,
  VisualGrabbingInvariant,
} from "./types.js";

export function splitJudgment(input: {
  snapshot: PageSnapshot;
  metrics: PageMetrics;
  config: UxConfig;
  persona: Persona | null;
  workflow: Workflow | null;
  viewportName: string;
  archetype: PageArchetype;
  navDepth: number;
  thresholds: JudgmentThresholds;
  salience: SalienceInvariant;
  lattice: LatticeInvariant;
  typography: TypographyInvariant;
  friction: FrictionInvariant;
  topology: TopologyInvariant;
  gestalt: GestaltInvariant;
  balance: BalanceInvariant;
  colorHarmony: ColorHarmonyInvariant;
  microTypography: MicroTypographyInvariant;
  clutter: ClutterInvariant;
  interactionSafety: InteractionSafetyInvariant;
  brandCraft: BrandCraftInvariant;
  visualGrabbing: VisualGrabbingInvariant;
  coupled: CoupledInvariant;
  existingFindings: Finding[];
}): { objective_findings: Finding[]; product_decisions: ProductDecision[]; judgmentFindings: Finding[] } {
  const judgmentFindings: Finding[] = [];
  const product_decisions: ProductDecision[] = [];
  let seq = 1;

  const push = (
    principle_id: string,
    severity: Finding["severity"],
    evidence: string,
    selector: string | null,
  ) => {
    judgmentFindings.push(
      attachGuidance(
        {
          id: `j${seq++}`,
          mark_id: null,
          selector,
          bbox: null,
          principle_id,
          severity,
          evidence,
          source: "deterministic",
          viewport: input.viewportName,
        },
        input.config,
        input.persona,
        input.workflow,
      ),
    );
  };

  if (input.typography.inversions >= input.thresholds.typeInversions) {
    const pair = input.typography.inversionPairs[0];
    push(
      "judgment.type.inversion",
      "major",
      `Typographic partial order inverted ${input.typography.inversions} time(s). ${pair ? `${pair.lower} weight ${pair.lowerWeight} exceeds ${pair.higher} weight ${pair.higherWeight}.` : ""}`.trim(),
      input.typography.levels.find((level) => level.level === pair?.lower)?.selector ?? "h1",
    );
  }

  if (input.lattice.sampleCount >= 6 && input.lattice.residualNorm > input.thresholds.latticeResidual) {
    push(
      "judgment.lattice.off-grid",
      input.archetype === "landing" || input.archetype === "form_flow" ? "major" : "minor",
      `L1 lattice residual ${input.lattice.residualL1}px on a ${input.lattice.gridPx}px grid (normalized ${input.lattice.residualNorm}, threshold ${input.thresholds.latticeResidual}).`,
      "body",
    );
  }

  if (input.lattice.sampleCount >= 6 && input.lattice.fragmentation > input.thresholds.railFragmentation) {
    push(
      "judgment.lattice.rail-fragmentation",
      "minor",
      `${input.lattice.railCount} distinct left-alignment rails vs ${input.lattice.expectedRails} expected for ${input.archetype} (fragmentation ${input.lattice.fragmentation}).`,
      "main",
    );
  }

  if (input.typography.styleEntropyNorm > input.thresholds.styleEntropy && input.typography.styleCount >= 7) {
    push(
      "judgment.type.sprawl",
      "minor",
      `${input.typography.styleCount} distinct type styles, normalized style entropy ${input.typography.styleEntropyNorm} (threshold ${input.thresholds.styleEntropy}).`,
      "body",
    );
  }

  if (input.friction.maxHickBits > input.thresholds.hickBits && input.archetype !== "dense_reference") {
    push(
      "judgment.friction.hick",
      input.archetype === "form_flow" ? "major" : "minor",
      `Hick-Hyman choice load ${input.friction.maxHickBits} bits exceeds ${input.thresholds.hickBits} for ${input.archetype}. Groups: ${input.friction.groups
        .map((group) => `${group.id}=${group.choiceCount}`)
        .join(", ")}.`,
      "body",
    );
  }

  if (input.friction.fittsIndex !== null && input.friction.fittsIndex > input.thresholds.fittsIndex && (input.friction.fittsWidth ?? 99) < 44) {
    push(
      "judgment.friction.fitts",
      "minor",
      `Fitts index ${input.friction.fittsIndex} for a ${input.friction.fittsWidth}px primary target at ${input.friction.fittsDistance}px (threshold ${input.thresholds.fittsIndex}).`,
      input.salience.controls[0]?.selector ?? "body",
    );
  }

  if (input.friction.chromeToContent > input.thresholds.chromeToContent && input.friction.chromePixels > 8000) {
    push(
      "judgment.friction.chrome-ratio",
      "minor",
      `Chrome-to-content pixel ratio ${input.friction.chromeToContent} exceeds ${input.thresholds.chromeToContent} (${input.friction.chromePixels} chrome px / ${input.friction.contentPixels} content px).`,
      "header",
    );
  }

  if (input.friction.formFieldCount > input.thresholds.formFields) {
    push(
      "judgment.friction.form-fields",
      input.archetype === "form_flow" ? "major" : "minor",
      `${input.friction.formFieldCount} visible form fields on this step (budget ${input.thresholds.formFields} for ${input.archetype}).`,
      "form",
    );
  }

  if (input.topology.graphPresent && input.topology.deadEndCount > 0) {
    push(
      "judgment.topology.dead-end",
      "major",
      `${input.topology.deadEndCount} dead-end screen(s) with no outbound path and no return orientation. Sinks: ${input.topology.sinkCount}.`,
      null,
    );
  }

  if (input.topology.graphPresent && input.topology.diameter > input.thresholds.graphDiameter) {
    push(
      "judgment.topology.diameter",
      "minor",
      `Navigation graph diameter ${input.topology.diameter} exceeds ${input.thresholds.graphDiameter} for ${input.archetype}.`,
      null,
    );
  }

  if (
    input.topology.graphPresent &&
    input.topology.primaryActionDepth !== null &&
    input.topology.primaryActionDepth > input.thresholds.primaryDepth
  ) {
    push(
      "judgment.topology.deep-primary",
      "minor",
      `Shortest path to a primary action is depth ${input.topology.primaryActionDepth} (budget ${input.thresholds.primaryDepth}).`,
      null,
    );
  }

  if (input.salience.competingTie && input.salience.tiedActions.length >= 2) {
    push(
      "judgment.salience.flat-hierarchy",
      "minor",
      `Focal salience is flat: dominance margin ${input.salience.dominanceMargin}, normalized entropy ${input.salience.entropyNorm}. Tied actions: ${input.salience.tiedActions.join("; ")}.`,
      input.salience.controls[0]?.selector ?? "body",
    );
    product_decisions.push({
      id: "pd-cta-priority",
      kind: "cta_priority",
      title: "Which action owns primary salience?",
      metric: { name: "dominance_margin", value: input.salience.dominanceMargin, unit: "p1/p2" },
      evidence: `Tied high-salience actions: ${input.salience.tiedActions.join("; ")}. Entropy H_norm=${input.salience.entropyNorm}.`,
      options: [
        {
          id: "cta-pick-one",
          label: `Make "${input.salience.tiedActions[0]}" the single primary CTA and demote the rest.`,
          tradeoff: "A single primary action speeds the default path and hides alternate business goals.",
        },
        {
          id: "cta-split-journeys",
          label: "Keep both actions, but split them across sequential steps or distinct journeys.",
          tradeoff: "Journey splitting preserves both goals and adds a navigation step.",
        },
      ],
      stakeholder: "product_lead",
    });
  }

  const densityHigh = input.metrics.density > input.config.budgets.max_density * 0.92;
  const whitespaceCalm = input.metrics.whitespaceRatio >= 0.42;
  if (input.archetype === "app_dashboard" && densityHigh && !whitespaceCalm) {
    product_decisions.push({
      id: "pd-density-whitespace",
      kind: "density_whitespace",
      title: "Power-user density vs calm whitespace",
      metric: { name: "density", value: input.metrics.density, unit: "ratio" },
      evidence: `Dashboard density ${input.metrics.density} with whitespace ${input.metrics.whitespaceRatio}. This is a persona trade-off, not a lattice or contrast defect.`,
      options: [
        {
          id: "density-keep",
          label: "Keep compact expert density for daily triage.",
          tradeoff: "Expert throughput stays high; first-run scanning gets harder.",
        },
        {
          id: "density-calm",
          label: "Increase spacing and hide secondary columns until requested.",
          tradeoff: "Calmer scanning costs vertical space and extra disclosure clicks.",
        },
      ],
      stakeholder: "product_lead",
    });
  }

  const headerChoices = input.friction.groups.find((group) => group.id === "header")?.choiceCount ?? 0;
  if (headerChoices >= 5 && headerChoices <= input.config.budgets.max_header_actions + 2) {
    product_decisions.push({
      id: "pd-disclosure",
      kind: "disclosure_upfront",
      title: "Progressive disclosure vs upfront controls",
      metric: { name: "header_choice_count", value: headerChoices, unit: "controls" },
      evidence: `Header exposes ${headerChoices} actions (${input.friction.groups.find((group) => group.id === "header")?.hickBits ?? 0} Hick-Hyman bits). Whether they stay visible is a product choice.`,
      options: [
        {
          id: "disclose-upfront",
          label: "Keep frequent actions visible in the header.",
          tradeoff: "Upfront controls reduce hunting and raise Hick-Hyman load.",
        },
        {
          id: "disclose-overflow",
          label: "Move infrequent actions into an overflow or command menu.",
          tradeoff: "A quieter header hides actions behind one extra step.",
        },
      ],
      stakeholder: "product_lead",
    });
  }

  if (input.topology.graphPresent && input.topology.diameter >= 4 && input.topology.deadEndCount === 0) {
    product_decisions.push({
      id: "pd-ia-depth",
      kind: "ia_depth",
      title: "Deep information architecture vs flatter navigation",
      metric: { name: "graph_diameter", value: input.topology.diameter, unit: "hops" },
      evidence: `Graph diameter is ${input.topology.diameter} with ${input.topology.nodeCount} screens and no dead ends. Depth is oriented, but still a product IA choice.`,
      options: [
        {
          id: "ia-keep-depth",
          label: "Keep the deeper hierarchy and preserve return paths.",
          tradeoff: "Deeper IA groups complexity and lengthens the path to some actions.",
        },
        {
          id: "ia-flatten",
          label: "Flatten one level so primary actions sit closer to entry.",
          tradeoff: "Shorter paths can crowd the entry screen with more choices.",
        },
      ],
      stakeholder: "product_lead",
    });
  }

  if (
    input.gestalt.sampleCount >= 3 &&
    (input.gestalt.separationRatio < input.thresholds.gestaltRatio || input.gestalt.detachedLabels >= 2)
  ) {
    push(
      input.gestalt.detachedLabels >= 2 ? "judgment.gestalt.detached-label" : "judgment.gestalt.separation",
      "minor",
      `Gestalt separation R=${input.gestalt.separationRatio} (d_inter ${input.gestalt.interMean} / d_intra ${input.gestalt.intraMean}), detached labels ${input.gestalt.detachedLabels}, bleeding groups ${input.gestalt.bleedingGroups}.`,
      input.gestalt.groups[0]?.id ?? "body",
    );
  }

  if (
    input.archetype !== "form_flow" &&
    input.balance.sampleCount >= 12 &&
    ((input.balance.offset > input.thresholds.balanceOffset && input.balance.quadrantVariance > input.thresholds.quadrantVariance) ||
      (input.balance.deadVoid && input.balance.offset > input.thresholds.balanceOffset))
  ) {
    push(
      input.balance.deadVoid ? "judgment.balance.dead-void" : "judgment.balance.lopsided",
      "minor",
      `Salience COM (${input.balance.comX}, ${input.balance.comY}) vs expected (${input.balance.expectedX}, ${input.balance.expectedY}); offset ${input.balance.offset}, quadrant variance ${input.balance.quadrantVariance}.`,
      "body",
    );
  }

  if (input.colorHarmony.semanticCollision) {
    push(
      "judgment.color.semantic-collision",
      "major",
      `Destructive and primary/chrome accents share a reddish OKLCH hue near ${input.colorHarmony.collisionHue ?? "unknown"}.`,
      "body",
    );
  }

  if (input.colorHarmony.hueClusterCount > input.thresholds.hueClusters && input.archetype !== "dense_reference") {
    push(
      "judgment.color.accent-competition",
      "minor",
      `${input.colorHarmony.hueClusterCount} saturated OKLCH hue clusters (budget ${input.thresholds.hueClusters}), chroma spread ${input.colorHarmony.chromaSpread}.`,
      "body",
    );
  }

  if (input.microTypography.proseCount >= 2 && input.microTypography.measureViolations >= 2) {
    push(
      "judgment.type.measure",
      "minor",
      `Long-form measure ranges ${input.microTypography.minMeasureCh}–${input.microTypography.maxMeasureCh}ch across ${input.microTypography.proseCount} prose blocks.`,
      "p",
    );
  }

  if (input.microTypography.proseCount >= 2 && input.microTypography.lineHeightViolations >= 2) {
    push(
      "judgment.type.line-height",
      "minor",
      `Body line-height ratio mean ${input.microTypography.meanLineHeightRatio} with ${input.microTypography.lineHeightViolations} out-of-band paragraphs.`,
      "p",
    );
  }

  if (input.microTypography.headingBindViolations >= 2) {
    push(
      "judgment.type.heading-bind",
      "minor",
      `${input.microTypography.headingBindViolations} headings sit closer to the previous section than to their own content.`,
      "h2",
    );
  }

  if (input.clutter.borderedCount >= 8 && input.clutter.p90Density > input.thresholds.clutterDensity) {
    push(
      "judgment.clutter.density",
      "minor",
      `P90 box-edge clutter ${input.clutter.p90Density} per 100×100 tile (threshold ${input.thresholds.clutterDensity}).`,
      "body",
    );
  }

  if (input.clutter.borderedCount >= 6 && input.clutter.maxNesting > input.thresholds.clutterNesting) {
    push(
      "judgment.clutter.nesting",
      "minor",
      `Bordered container nesting depth ${input.clutter.maxNesting} exceeds ${input.thresholds.clutterNesting}.`,
      "body",
    );
  }

  if (input.interactionSafety.adjacentHazards > 0) {
    push(
      "judgment.safety.destructive-adjacent",
      "major",
      `Destructive control sits ${input.interactionSafety.minDestructiveGap}px from a same-prominence safe CTA (budget ${input.thresholds.destructiveGap}px).`,
      input.interactionSafety.hazardSelector,
    );
  }

  if (!input.interactionSafety.focusVisibleOk && !/^https?:/i.test(input.snapshot.url)) {
    push(
      "judgment.safety.focus-delta",
      "major",
      input.interactionSafety.focusEvidence,
      "button",
    );
  }

  const slopSignals =
    Number(input.brandCraft.chromeGradientGlow >= 3) +
    Number(input.brandCraft.pillInflation > input.thresholds.pillInflation) +
    Number(input.brandCraft.radiusViolations >= 2) +
    Number(input.brandCraft.monotoneCards >= 3);
  if (input.brandCraft.slopScore > input.thresholds.slopScore && slopSignals >= 2) {
    push(
      "judgment.brand.slop",
      "minor",
      `Brand-craft slop score ${input.brandCraft.slopScore}: chrome gradient/glow ${input.brandCraft.chromeGradientGlow}, pill inflation ${input.brandCraft.pillInflation}, radius violations ${input.brandCraft.radiusViolations}, monotone cards ${input.brandCraft.monotoneCards}.`,
      "body",
    );
  }

  const scoredCards = input.visualGrabbing.anchoredCount + input.visualGrabbing.centeredCount;
  if (
    input.archetype !== "dense_reference" &&
    scoredCards >= 3 &&
    input.visualGrabbing.centeredCount >= 2 &&
    input.visualGrabbing.cornerAnchorRatio < input.thresholds.cornerAnchorMin
  ) {
    push(
      "judgment.grab.corner-anchor",
      "minor",
      `Corner-anchor ratio ${input.visualGrabbing.cornerAnchorRatio} across ${scoredCards} cards (${input.visualGrabbing.centeredCount} centered).`,
      "article",
    );
  }

  if (input.visualGrabbing.scanRailSamples >= 3 && input.visualGrabbing.scanRailVariance > input.thresholds.scanRailVariance) {
    push(
      "judgment.grab.scan-rail",
      "minor",
      `Reading-start scan-rail variance ${input.visualGrabbing.scanRailVariance} across ${input.visualGrabbing.scanRailSamples} cards.`,
      "article",
    );
  }

  if (
    input.visualGrabbing.saccadeAnchors >= 5 &&
    input.visualGrabbing.saccadeDistance > input.thresholds.saccadeDistance &&
    input.visualGrabbing.saccadeReversals >= input.thresholds.saccadeReversals
  ) {
    push(
      "judgment.grab.saccade",
      "minor",
      `Saccade path ${input.visualGrabbing.saccadeDistance}px with ${input.visualGrabbing.saccadeReversals} horizontal reversals across ${input.visualGrabbing.saccadeAnchors} anchors.`,
      "body",
    );
  }

  if (
    input.archetype !== "article_docs" &&
    input.archetype !== "dense_reference" &&
    input.visualGrabbing.listRowCount >= 5 &&
    (input.visualGrabbing.missingDiscriminators >= 5 || input.visualGrabbing.numericMisalign >= 5)
  ) {
    push(
      "judgment.grab.parafoveal",
      "minor",
      `Dense list of ${input.visualGrabbing.listRowCount} rows: ${input.visualGrabbing.missingDiscriminators} lack a leading discriminator, ${input.visualGrabbing.numericMisalign} numeric cells are unaligned.`,
      "table",
    );
  }

  if (input.visualGrabbing.figureGroundMisses >= 2) {
    push(
      "judgment.grab.figure-ground",
      "minor",
      `${input.visualGrabbing.figureGroundMisses} containers dissolve into the parent surface (|ΔL| < ${input.thresholds.figureGroundDelta}) with no border or shadow.`,
      "article",
    );
  }

  if (input.visualGrabbing.iconAlignSamples >= 3 && input.visualGrabbing.iconAlignMisses >= 2) {
    push(
      "judgment.grab.icon-align",
      "minor",
      `${input.visualGrabbing.iconAlignMisses}/${input.visualGrabbing.iconAlignSamples} icon+text rows drift more than ${input.thresholds.iconAlignPx}px vertically.`,
      "button",
    );
  }

  if (input.visualGrabbing.ellipsisCliffs >= 2) {
    push(
      "judgment.grab.ellipsis",
      "minor",
      `${input.visualGrabbing.ellipsisCliffs} labels ellipsize more than 20% of their text while the parent still has unused horizontal space.`,
      "body",
    );
  }

  if (input.visualGrabbing.thumbZoneRisk) {
    if (input.archetype === "form_flow" || input.archetype === "landing") {
      push(
        "judgment.grab.thumb-zone",
        "minor",
        `Primary CTA ${input.visualGrabbing.primaryCtaSelector ?? ""} sits in the top-far thumb corner with no bottom action bar.`,
        input.visualGrabbing.primaryCtaSelector,
      );
    }
    product_decisions.push({
      id: "pd-thumb-zone",
      kind: "thumb_zone",
      title: "Top-far primary CTA vs reachable thumb action",
      metric: { name: "thumb_zone_risk", value: 1, unit: "flag" },
      evidence: `On a ${input.snapshot.viewport.width}px viewport the primary CTA sits in the top-far corner and no sticky bottom action is present.`,
      options: [
        {
          id: "thumb-bottom-bar",
          label: "Move the primary CTA into a sticky bottom action bar.",
          tradeoff: "Thumb reach improves and the top chrome can stay quieter.",
        },
        {
          id: "thumb-keep-header",
          label: "Keep the header CTA for brand or desktop-parity reasons.",
          tradeoff: "Desktop parity stays intact and one-handed mobile reach gets worse.",
        },
      ],
      stakeholder: "product_lead",
    });
  }

  if (input.coupled.decisionParalysis) {
    push(
      "judgment.coupled.decision-paralysis",
      "minor",
      `High Hick load ${input.friction.maxHickBits} bits couples with a weak dominance margin ${input.salience.dominanceMargin} (score ${input.coupled.paralysisScore}).`,
      "body",
    );
  }
  if (input.coupled.visualSoup) {
    push(
      "judgment.coupled.visual-soup",
      "minor",
      `Box-edge clutter couples with weak Gestalt separation (score ${input.coupled.soupScore}).`,
      "body",
    );
  }
  if (input.coupled.misclickHazard) {
    push(
      "judgment.coupled.misclick-hazard",
      "major",
      `Tight Fitts spacing couples with a destructive-adjacent safe CTA (score ${input.coupled.misclickScore}).`,
      input.interactionSafety.hazardSelector,
    );
  }
  if (input.coupled.hierarchyCollapse) {
    push(
      "judgment.coupled.hierarchy-collapse",
      "major",
      `Typographic inversions couple with flat salience entropy ${input.salience.entropyNorm} (score ${input.coupled.collapseScore}).`,
      "h1",
    );
  }

  if (input.colorHarmony.highChromaBrand) {
    product_decisions.push({
      id: "pd-brand-palette",
      kind: "brand_palette",
      title: "Intentional high-chroma brand palette vs restrained chrome",
      metric: { name: "mean_oklch_chroma", value: input.colorHarmony.meanChroma, unit: "C" },
      evidence: `${input.colorHarmony.hueClusterCount} hue cluster(s) with mean OKLCH chroma ${input.colorHarmony.meanChroma}. A loud brand palette can be intentional.`,
      options: [
        {
          id: "palette-keep",
          label: "Keep the high-chroma brand accent as the single saturated voice.",
          tradeoff: "Brand recognition stays high and secondary chrome must stay quieter.",
        },
        {
          id: "palette-restrain",
          label: "Restrain chroma on chrome and keep saturation for the primary CTA only.",
          tradeoff: "Scanning gets calmer and the brand mark is less immediate.",
        },
      ],
      stakeholder: "product_lead",
    });
  }

  if (input.archetype === "app_dashboard" && input.clutter.p90Density > input.thresholds.clutterDensity * 0.8 && input.metrics.density > 0.28) {
    product_decisions.push({
      id: "pd-density-power-user",
      kind: "density_power_user",
      title: "Power-user high-density layout vs calmer scanning",
      metric: { name: "clutter_p90", value: input.clutter.p90Density, unit: "edges/tile" },
      evidence: `Dashboard clutter p90 ${input.clutter.p90Density} with density ${input.metrics.density}. Expert density can be a product choice when grouping stays intact.`,
      options: [
        {
          id: "density-keep-power",
          label: "Keep compact expert density for daily triage.",
          tradeoff: "Throughput stays high and first-run scanning gets harder.",
        },
        {
          id: "density-open",
          label: "Open spacing and hide secondary columns until requested.",
          tradeoff: "Calmer scanning costs vertical space and extra disclosure.",
        },
      ],
      stakeholder: "product_lead",
    });
  }

  const objective_findings = [...input.existingFindings, ...judgmentFindings];
  return { objective_findings, product_decisions, judgmentFindings };
}
