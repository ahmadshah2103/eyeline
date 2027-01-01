import { round4 } from "./math.js";
import type {
  ClutterInvariant,
  CoupledInvariant,
  FrictionInvariant,
  GestaltInvariant,
  InteractionSafetyInvariant,
  JudgmentThresholds,
  SalienceInvariant,
  TypographyInvariant,
} from "./types.js";

export function computeCoupled(input: {
  salience: SalienceInvariant;
  typography: TypographyInvariant;
  friction: FrictionInvariant;
  gestalt: GestaltInvariant;
  clutter: ClutterInvariant;
  interactionSafety: InteractionSafetyInvariant;
  thresholds: JudgmentThresholds;
}): CoupledInvariant {
  const hickHigh = input.friction.maxHickBits > input.thresholds.hickBits;
  const dominanceLow = input.salience.dominanceMargin < input.thresholds.dominanceTie || input.salience.entropyNorm >= input.thresholds.entropyFlat;
  const paralysisScore = (hickHigh ? input.friction.maxHickBits / Math.max(0.1, input.thresholds.hickBits) : 0) *
    (dominanceLow ? 1 / Math.max(0.2, input.salience.dominanceMargin) : 0);

  const clutterHigh = input.clutter.p90Density > input.thresholds.clutterDensity || input.clutter.maxNesting >= input.thresholds.clutterNesting;
  const gestaltWeak =
    input.gestalt.sampleCount >= 2 &&
    (input.gestalt.separationRatio < input.thresholds.gestaltRatio || input.gestalt.bleedingGroups > 0 || input.gestalt.detachedLabels > 0);
  const soupScore = (clutterHigh ? input.clutter.p90Density / Math.max(0.1, input.thresholds.clutterDensity) : 0) *
    (gestaltWeak ? 1 / Math.max(0.2, input.gestalt.separationRatio) : 0);

  const fittsTight =
    input.friction.fittsIndex !== null &&
    input.friction.fittsIndex > input.thresholds.fittsIndex &&
    (input.friction.fittsWidth ?? 99) < 44;
  const destructiveAdjacent = input.interactionSafety.adjacentHazards > 0;
  const misclickScore = (fittsTight || destructiveAdjacent ? 1 : 0) * (destructiveAdjacent ? 1.4 : 0) + (fittsTight && destructiveAdjacent ? 1 : 0);

  const inversions = input.typography.inversions >= input.thresholds.typeInversions;
  const flatSalience = input.salience.entropyNorm >= input.thresholds.entropyFlat && input.salience.controls.length >= 3;
  const collapseScore = (inversions ? input.typography.inversions : 0) * (flatSalience ? input.salience.entropyNorm : 0);

  return {
    decisionParalysis: hickHigh && dominanceLow && input.salience.controls.length >= 2,
    visualSoup: clutterHigh && gestaltWeak,
    misclickHazard: destructiveAdjacent && (fittsTight || (input.interactionSafety.minDestructiveGap ?? 99) < input.thresholds.destructiveGap),
    hierarchyCollapse: inversions && flatSalience,
    paralysisScore: round4(paralysisScore),
    soupScore: round4(soupScore),
    misclickScore: round4(misclickScore),
    collapseScore: round4(collapseScore),
  };
}
