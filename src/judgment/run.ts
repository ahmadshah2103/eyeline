import { inferArchetype } from "../context/archetype.js";
import type { NavGraph } from "../graph/types.js";
import type { Finding, PageMetrics, PageSnapshot, Persona, UxConfig, Workflow } from "../types.js";
import { computeFriction } from "./friction.js";
import { computeLattice } from "./lattice.js";
import { computeSalience } from "./salience.js";
import { splitJudgment } from "./split.js";
import { thresholdsFor } from "./thresholds.js";
import { computeTopology } from "./topology.js";
import { computeTypography } from "./typography.js";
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

  const [salience, lattice, typography, friction] = await Promise.all([
    Promise.resolve().then(() => computeSalience(input.snapshot, archetype, thresholds)),
    Promise.resolve().then(() => computeLattice(input.snapshot, archetype)),
    Promise.resolve().then(() => computeTypography(input.snapshot)),
    Promise.resolve().then(() => computeFriction(input.snapshot)),
  ]);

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
    objective_findings: split.objective_findings,
    product_decisions: split.product_decisions,
    judgmentMs: Date.now() - started,
  };
}

export function judgmentFindingsOf(report: JudgmentReport, existing: Finding[]): Finding[] {
  const existingIds = new Set(existing.map((finding) => finding.id));
  return report.objective_findings.filter((finding) => !existingIds.has(finding.id));
}
