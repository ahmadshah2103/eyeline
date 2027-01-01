import type { Finding, ProductDecision, Severity } from "../types.js";
import type { TopologyInvariant } from "../judgment/types.js";

export interface NavLandmark {
  role: string;
  label: string;
}

export interface NavAction {
  label: string;
  selector: string;
  role: string | null;
}

export interface NavHierarchySignature {
  h1Size: number | null;
  h1Weight: number | null;
  primaryCtaLabel: string | null;
  primaryCtaProminence: number | null;
  navChromeWeight: number | null;
  navChromeSize: number | null;
}

export interface NavReturnPaths {
  breadcrumb: boolean;
  backControl: boolean;
  activeNav: boolean;
}

export interface NavNode {
  id: string;
  url: string;
  trigger: string | null;
  depth: number;
  title: string;
  h1: string | null;
  dialogTitle: string | null;
  selectedTab: string | null;
  activeNav: string | null;
  landmarks: NavLandmark[];
  primaryActions: NavAction[];
  hierarchy: NavHierarchySignature;
  returnPaths: NavReturnPaths;
  visitedAt: string;
}

export interface NavTrigger {
  label: string;
  selector: string;
  role: string | null;
}

export interface NavEdge {
  id: string;
  from: string;
  to: string | null;
  trigger: NavTrigger;
  latencyMs: number;
  focusPreserved: boolean;
  returnPath: boolean;
  broken: boolean;
  error: string | null;
}

export interface NavGraph {
  version: 1;
  entry: string;
  updatedAt: string;
  nodes: Record<string, NavNode>;
  edges: NavEdge[];
}

export interface NavGraphFinding {
  id: string;
  principle_id: string;
  severity: Severity;
  screen_id: string | null;
  edge_id: string | null;
  evidence: string;
  user_impact: string;
  resolution_options: Finding["resolution_options"];
}

export interface NavGraphResult {
  target: string;
  graphPath: string;
  graph: NavGraph;
  findings: NavGraphFinding[];
  merged: boolean;
  nodeCount: number;
  edgeCount: number;
  topology: TopologyInvariant;
  objective_findings: NavGraphFinding[];
  product_decisions: ProductDecision[];
}

export interface NavGraphDiff {
  beforePath: string;
  afterPath: string;
  brokenTransitions: NavEdge[];
  lostReturnPaths: Array<{ before: NavEdge; after: NavEdge }>;
  newDeadEnds: NavNode[];
  findings: NavGraphFinding[];
}

export interface NavGraphOptions {
  target: string;
  cwd?: string;
  graphPath?: string;
  outDir?: string;
  viewport?: { width: number; height: number };
  maxDepth?: number;
  maxScreens?: number;
  maxTriggers?: number;
  timeoutMs?: number;
  merge?: boolean;
  clicks?: string[];
  waitFor?: string;
}

export interface ScreenCapture {
  url: string;
  title: string;
  h1: string | null;
  h1Size: number | null;
  h1Weight: number | null;
  dialogTitle: string | null;
  selectedTab: string | null;
  activeNav: string | null;
  landmarks: NavLandmark[];
  primaryActions: NavAction[];
  primaryCtaLabel: string | null;
  primaryCtaProminence: number | null;
  navChromeWeight: number | null;
  navChromeSize: number | null;
  breadcrumb: boolean;
  backControl: boolean;
  focusTag: string | null;
  focusName: string | null;
}
