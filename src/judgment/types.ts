import type { Finding, PageArchetype, ProductDecision } from "../types.js";

export type SemanticLevel = "H1" | "H2" | "H3" | "body" | "meta";

export interface SalienceControl {
  selector: string;
  name: string;
  weight: number;
  probability: number;
  chroma: number;
  inNav: boolean;
  inHeader: boolean;
}

export interface SalienceInvariant {
  controls: SalienceControl[];
  entropy: number;
  entropyNorm: number;
  dominanceMargin: number;
  topProbability: number;
  secondProbability: number;
  competingTie: boolean;
  tiedActions: string[];
}

export interface LatticeInvariant {
  gridPx: 4 | 8;
  sampleCount: number;
  residualL1: number;
  residualNorm: number;
  leftEdges: number[];
  railCount: number;
  expectedRails: number;
  fragmentation: number;
  gapCount: number;
  gapResidualNorm: number;
}

export interface TypeLevelSample {
  level: SemanticLevel;
  selector: string;
  fontSize: number;
  fontWeight: number;
  contrastFactor: number;
  weight: number;
}

export interface TypographyInvariant {
  levels: TypeLevelSample[];
  inversions: number;
  inversionPairs: Array<{ higher: SemanticLevel; lower: SemanticLevel; higherWeight: number; lowerWeight: number }>;
  styleCount: number;
  styleEntropy: number;
  styleEntropyNorm: number;
}

export interface ActionGroupFriction {
  id: string;
  choiceCount: number;
  hickBits: number;
}

export interface FrictionInvariant {
  groups: ActionGroupFriction[];
  maxHickBits: number;
  fittsIndex: number | null;
  fittsDistance: number | null;
  fittsWidth: number | null;
  chromePixels: number;
  contentPixels: number;
  chromeToContent: number;
  formFieldCount: number;
}

export interface TopologyInvariant {
  graphPresent: boolean;
  nodeCount: number;
  edgeCount: number;
  sinkCount: number;
  deadEndCount: number;
  diameter: number;
  primaryActionDepth: number | null;
  currentDepth: number;
}

export interface GestaltGroup {
  id: string;
  kind: "form-pair" | "nav" | "card" | "cluster";
  memberCount: number;
  intra: number;
  bbox: { x: number; y: number; width: number; height: number };
}

export interface GestaltInvariant {
  groups: GestaltGroup[];
  intraMean: number;
  interMean: number;
  separationRatio: number;
  silhouette: number;
  detachedLabels: number;
  bleedingGroups: number;
  sampleCount: number;
}

export interface BalanceInvariant {
  comX: number;
  comY: number;
  expectedX: number;
  expectedY: number;
  offset: number;
  quadrantWeights: [number, number, number, number];
  quadrantVariance: number;
  deadVoid: boolean;
  dir: "ltr" | "rtl";
  sampleCount: number;
}

export interface ColorHarmonyInvariant {
  hueClusterCount: number;
  chromaSpread: number;
  meanChroma: number;
  semanticCollision: boolean;
  collisionHue: number | null;
  destructiveCount: number;
  competingAccents: number;
  highChromaBrand: boolean;
  sampleCount: number;
}

export interface MicroTypographyInvariant {
  proseCount: number;
  meanMeasureCh: number;
  maxMeasureCh: number;
  minMeasureCh: number;
  measureViolations: number;
  meanLineHeightRatio: number;
  lineHeightViolations: number;
  headingBindViolations: number;
  headingSampleCount: number;
}

export interface ClutterInvariant {
  tileCount: number;
  meanDensity: number;
  p90Density: number;
  maxNesting: number;
  borderedCount: number;
  dividerCount: number;
  badgeCount: number;
}

export interface InteractionSafetyInvariant {
  destructiveCount: number;
  adjacentHazards: number;
  minDestructiveGap: number | null;
  hazardSelector: string | null;
  focusVisibleOk: boolean;
  focusEvidence: string;
}

export interface CoupledInvariant {
  decisionParalysis: boolean;
  visualSoup: boolean;
  misclickHazard: boolean;
  hierarchyCollapse: boolean;
  paralysisScore: number;
  soupScore: number;
  misclickScore: number;
  collapseScore: number;
}

export interface BrandCraftInvariant {
  gradientCount: number;
  glowCount: number;
  chromeGradientGlow: number;
  pillCount: number;
  headingActionCount: number;
  pillInflation: number;
  radiusViolations: number;
  radiusSampleCount: number;
  meanRadiusResidual: number;
  monotoneCards: number;
  cardSampleCount: number;
  slopScore: number;
}

export interface VisualGrabbingInvariant {
  cardCount: number;
  anchoredCount: number;
  centeredCount: number;
  exemptCount: number;
  cornerAnchorRatio: number;
  scanRailVariance: number;
  scanRailSamples: number;
  huntingCards: number;
  saccadeDistance: number;
  saccadeReversals: number;
  saccadeAnchors: number;
  listRowCount: number;
  missingDiscriminators: number;
  numericMisalign: number;
  figureGroundMisses: number;
  iconAlignMisses: number;
  iconAlignSamples: number;
  thumbZoneRisk: boolean;
  primaryCtaSelector: string | null;
  ellipsisCliffs: number;
}

export type { ProductDecision };

export interface JudgmentThresholds {
  dominanceTie: number;
  entropyFlat: number;
  latticeResidual: number;
  railFragmentation: number;
  typeInversions: number;
  styleEntropy: number;
  hickBits: number;
  fittsIndex: number;
  chromeToContent: number;
  formFields: number;
  graphDiameter: number;
  primaryDepth: number;
  gestaltRatio: number;
  balanceOffset: number;
  quadrantVariance: number;
  hueClusters: number;
  lineMeasureMax: number;
  lineMeasureMin: number;
  lineHeightMin: number;
  lineHeightMax: number;
  clutterDensity: number;
  clutterNesting: number;
  destructiveGap: number;
  slopScore: number;
  pillInflation: number;
  radiusResidual: number;
  cornerAnchorMin: number;
  scanRailVariance: number;
  saccadeDistance: number;
  saccadeReversals: number;
  figureGroundDelta: number;
  iconAlignPx: number;
}

export interface JudgmentReport {
  thesis: string;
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
  objective_findings: Finding[];
  product_decisions: ProductDecision[];
  judgmentMs: number;
}

export const JUDGMENT_THESIS =
  "95% of UX judgment is objective and deterministic once salience, lattice, type, friction, topology, Gestalt grouping, spatial balance, OKLCH harmony, micro-typography, clutter, interaction safety, brand-craft fingerprints, corner-anchor scanability, and coupled interactions are conditioned on screen archetype and navigation depth. The remaining 5% is isolated as product_decisions for leads.";
