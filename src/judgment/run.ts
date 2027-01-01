import { inferArchetype } from "../context/archetype.js";
import type { NavGraph } from "../graph/types.js";
import type { Finding, PageMetrics, PageSnapshot, Persona, UxConfig, Workflow } from "../types.js";
import { computeBalance } from "./balance.js";
import { computeBrandCraft } from "./brandCraft.js";
import { computeBrandPhysics } from "./brandPhysics.js";
import { computeClutter } from "./clutter.js";
import { computeColorHarmony } from "./colorHarmony.js";
import { computeCoupled } from "./coupled.js";
import { computeFriction } from "./friction.js";
import { computeGestalt } from "./gestalt.js";
import { computeInteractionSafety } from "./interactionSafety.js";
import { computeLattice } from "./lattice.js";
import { computeMicroTypography } from "./microTypography.js";
import { evaluateProductProfile, inferProductProfile, loadProductProfile } from "./productProfile.js";
import { computeSalience } from "./salience.js";
import { splitJudgment } from "./split.js";
import { thresholdsFor } from "./thresholds.js";
import { computeTopology } from "./topology.js";
import { computeTypography } from "./typography.js";
import { computeUncannyFeel } from "./uncannyFeel.js";
import { computeVisualGrabbing } from "./visualGrabbing.js";
import { JUDGMENT_THESIS, type JudgmentReport } from "./types.js";

export async function runJudgment(input: {
  snapshot: PageSnapshot;
  metrics: PageMetrics;
  config: UxConfig;
  persona: Persona | null;
  workflow: Workflow | null;
  viewportName: string;
  existingFindings: Finding[];
  cwd: string;
  graph?: NavGraph | null;
  graphPath?: string;
  navDepth?: number;
}): Promise<JudgmentReport> {
  const started = Date.now();
  const archetype = inferArchetype(input.snapshot);
  const topology = await computeTopology({
    snapshot: input.snapshot,
    cwd: input.cwd,
    ...(input.graphPath ? { graphPath: input.graphPath } : {}),
    ...(input.graph !== undefined ? { graph: input.graph } : {}),
  });
  const navDepth = input.navDepth ?? topology.currentDepth;
  const thresholds = thresholdsFor(archetype, navDepth);

  const [
    salience,
    lattice,
    typography,
    friction,
    gestalt,
    balance,
    colorHarmony,
    microTypography,
    clutter,
    interactionSafety,
    brandCraft,
    visualGrabbing,
    uncannyFeel,
    brandPhysics,
  ] = await Promise.all([
    Promise.resolve().then(() => computeSalience(input.snapshot, archetype, thresholds)),
    Promise.resolve().then(() => computeLattice(input.snapshot, archetype)),
    Promise.resolve().then(() => computeTypography(input.snapshot)),
    Promise.resolve().then(() => computeFriction(input.snapshot)),
    Promise.resolve().then(() => computeGestalt(input.snapshot)),
    Promise.resolve().then(() => computeBalance(input.snapshot, archetype)),
    Promise.resolve().then(() => computeColorHarmony(input.snapshot)),
    Promise.resolve().then(() => computeMicroTypography(input.snapshot, archetype)),
    Promise.resolve().then(() => computeClutter(input.snapshot)),
    Promise.resolve().then(() => computeInteractionSafety(input.snapshot, thresholds.destructiveGap)),
    Promise.resolve().then(() => computeBrandCraft(input.snapshot)),
    Promise.resolve().then(() => computeVisualGrabbing(input.snapshot)),
    Promise.resolve().then(() => computeUncannyFeel(input.snapshot)),
    Promise.resolve().then(() => computeBrandPhysics(input.snapshot)),
  ]);

  const loadedProfile = await loadProductProfile(input.cwd);
  const profile = loadedProfile ?? inferProductProfile(input.snapshot, input.metrics);
  const productProfile = evaluateProductProfile({
    snapshot: input.snapshot,
    metrics: input.metrics,
    profile,
  });

  const coupled = computeCoupled({
    salience,
    typography,
    friction,
    gestalt,
    clutter,
    interactionSafety,
    thresholds,
  });

  const split = splitJudgment({
    snapshot: input.snapshot,
    metrics: input.metrics,
    config: input.config,
    persona: input.persona,
    workflow: input.workflow,
    viewportName: input.viewportName,
    archetype,
    navDepth,
    thresholds,
    salience,
    lattice,
    typography,
    friction,
    topology,
    gestalt,
    balance,
    colorHarmony,
    microTypography,
    clutter,
    interactionSafety,
    brandCraft,
    visualGrabbing,
    coupled,
    uncannyFeel,
    brandPhysics,
    productProfile,
    existingFindings: input.existingFindings,
  });

  return {
    thesis: JUDGMENT_THESIS,
    archetype,
    navDepth,
    thresholds,
    salience,
    lattice,
    typography,
    friction,
    topology,
    gestalt,
    balance,
    colorHarmony,
    microTypography,
    clutter,
    interactionSafety,
    brandCraft,
    visualGrabbing,
    coupled,
    uncannyFeel,
    brandPhysics,
    productProfile,
    objective_findings: split.objective_findings,
    product_decisions: split.product_decisions,
    judgmentMs: Date.now() - started,
  };
}

export function judgmentFindingsOf(report: JudgmentReport, existing: Finding[]): Finding[] {
  const existingIds = new Set(existing.map((finding) => finding.id));
  return report.objective_findings.filter((finding) => !existingIds.has(finding.id));
}
