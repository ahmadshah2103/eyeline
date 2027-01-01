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
  objective_findings: Finding[];
  product_decisions: ProductDecision[];
  judgmentMs: number;
}

export const JUDGMENT_THESIS =
  "95% of UX judgment is objective and deterministic once salience, lattice, type, friction, and topology are conditioned on screen archetype and navigation depth. The remaining 5% is isolated as product_decisions for leads.";
