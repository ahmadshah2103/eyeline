import type { JudgmentReport } from "./judgment/types.js";

export type Severity = "critical" | "major" | "minor";
export type VisualSeverity = "critical" | "warning" | "info";
export type PresetName = "linear-minimal" | "adobe-spectrum" | "saas-dashboard";
export type DensityTier = "compact" | "comfortable" | "spacious";
export type Expertise = "novice" | "intermediate" | "expert";
export type RegionRole =
  | "header"
  | "nav"
  | "sidebar"
  | "main"
  | "aside"
  | "footer"
  | "banner"
  | "unknown";
export type RegionPriority = "primary" | "secondary" | "chrome";
export type ChangeKind = "css" | "token" | "hierarchy" | "content" | "layout" | "copy";
export type PageArchetype = "landing" | "app_dashboard" | "dense_reference" | "article_docs" | "form_flow";

export type ProductDecisionKind =
  | "cta_priority"
  | "density_whitespace"
  | "disclosure_upfront"
  | "ia_depth"
  | "brand_palette"
  | "density_power_user"
  | "thumb_zone"
  | "audience"
  | "density"
  | "radius_family"
  | "brand_hue"
  | "primary_cta_goal";

export interface ProductDecisionOption {
  id: string;
  label: string;
  tradeoff: string;
}

export interface ProductDecision {
  id: string;
  kind: ProductDecisionKind;
  title: string;
  metric: {
    name: string;
    value: number;
    unit: string;
  };
  evidence: string;
  options: ProductDecisionOption[];
  stakeholder: "product_lead";
  lock_snippet?: string;
  locked?: boolean;
}

export type ProductLockKey = "audience" | "density" | "radiusFamily" | "brandHue" | "primaryCtaGoal";
export type AudienceKind = "novice" | "mixed" | "expert";
export type RadiusFamily = "sharp" | "soft" | "round" | "pill";

export interface ProductProfile {
  audience: AudienceKind;
  density: DensityTier;
  radiusFamily: RadiusFamily;
  brandHue: number;
  primaryCtaGoal: string;
  locked: ProductLockKey[];
  inferred: boolean;
}

export interface BBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Rgba {
  r: number;
  g: number;
  b: number;
  a: number;
}

export interface Persona {
  id: string;
  role: string;
  expertise: Expertise;
  state: string;
  primary_goal: string;
}

export interface Workflow {
  id: string;
  route?: string;
  primary_cta: string;
  max_competing_high_attention: number;
  persona_id?: string;
}

export interface Budgets {
  max_distinct_saturated_hues: number;
  max_header_actions: number;
  min_contrast: number;
  min_contrast_aaa?: number;
  max_density: number;
  min_touch_target: number;
  max_high_attention_elements: number;
  min_font_size: number;
  max_color_entropy: number;
  density_tier: DensityTier;
}

export interface Principle {
  id: string;
  title: string;
  description: string;
  severity_default: Severity;
}

export interface GoldenExample {
  id: string;
  label: "good" | "bad";
  path: string;
  notes?: string;
}

export interface UxConfig {
  version: 1;
  preset: PresetName;
  personas: Persona[];
  workflows: Workflow[];
  budgets: Budgets;
  principles: Principle[];
  examples: GoldenExample[];
  viewports: Array<{ name: string; width: number; height: number }>;
}

export interface ExtractedNode {
  markHint: number;
  selector: string;
  tag: string;
  role: string | null;
  id: string | null;
  testId: string | null;
  name: string;
  text: string;
  bbox: BBox;
  zIndex: number;
  stacking: boolean;
  fontSize: number;
  fontWeight: number;
  color: string;
  backgroundColor: string;
  effectiveBackground: string;
  borderColor: string;
  opacity: number;
  overflowX: string;
  overflowY: string;
  textOverflow: string;
  boxShadow: string;
  position: string;
  display: string;
  visibility: string;
  interactive: boolean;
  heading: boolean;
  inHeader: boolean;
  inNav: boolean;
  inMain: boolean;
  clippedText: boolean;
  overflowing: boolean;
  contrastRatio: number | null;
  contrastUncertain: boolean;
  hasDirectText: boolean;
  paintBuried: boolean;
  decorative: boolean;
  primaryControl: boolean;
  disabled: boolean;
  behindModal: boolean;
  inFooter: boolean;
  targetTooSmall: boolean;
  inlineLink: boolean;
  visuallyHidden: boolean;
  occluded: boolean;
  occludedBy: string | null;
  chroma: number;
  hue: number | null;
  saturation: number;
  lightness: number;
  parentSelector: string | null;
  lineHeight: number;
  marginTop: number;
  marginBottom: number;
  borderTopWidth: number;
  outlineStyle: string;
  outlineWidth: number;
  borderRadius: number;
  paddingTop: number;
  paddingLeft: number;
  paddingRight: number;
  textAlign: string;
  backgroundImage: string;
  fontVariantNumeric: string;
  clientWidth: number;
  scrollWidth: number;
  iconBox: BBox | null;
  cursor: string;
  textDecorationLine: string;
  paddingBottom: number;
  clientHeight: number;
  scrollHeight: number;
  wordCount: number;
  lineCount: number;
  lastLineWidth: number;
  prevLineWidth: number;
  lastLineWords: number;
  clickable: boolean;
  hasChevron: boolean;
  hoverFontWeight: number | null;
  hoverBorderWidth: number | null;
  hoverWidthDelta: number;
  hoverVisualDelta: boolean;
}

export interface FocusVisibleSnapshot {
  stylesheetReadable: boolean;
  explicitOutlineReset: boolean;
  replacementRuleCount: number;
  outlineNoneInteractive: number;
  interactiveCount: number;
}

export interface ExtractedRegion {
  selector: string;
  role: RegionRole;
  bbox: BBox;
  elementCount: number;
  label: string;
}

export interface PageSnapshot {
  url: string;
  title: string;
  h1: string | null;
  viewport: { width: number; height: number };
  documentSize: { width: number; height: number };
  horizontalOverflowPx: number;
  headerActionCount: number;
  nodes: ExtractedNode[];
  regions: ExtractedRegion[];
  extractMs: number;
  domNodeCount: number;
  shadowRootCount: number;
  archetypeHint: PageArchetype;
  dir: "ltr" | "rtl";
  focusVisible: FocusVisibleSnapshot;
}

export interface PageMetrics {
  url: string;
  title: string;
  viewport: { width: number; height: number };
  documentSize: { width: number; height: number };
  horizontalOverflowPx: number;
  whitespaceRatio: number;
  density: number;
  visibleNodeCount: number;
  interactiveCount: number;
  headerActionCount: number;
  distinctSaturatedHues: number;
  saturatedHueBuckets: number[];
  colorEntropy: number;
  uniqueColorCount: number;
  axeViolationCount: number;
  extractMs: number;
  domNodeCount: number;
  shadowRootCount: number;
}

export interface Mark {
  mark_id: number;
  selector: string;
  bbox: BBox;
  name: string;
  role: string | null;
  interactive: boolean;
  attention: number;
  attention_tier: "high" | "medium" | "low";
}

export interface ResolutionChange {
  kind: ChangeKind;
  suggestion: string;
}

export interface ResolutionOption {
  id: string;
  summary: string;
  selector: string | null;
  mark_id: number | null;
  change: ResolutionChange;
  tradeoff: string;
}

export interface Finding {
  id: string;
  mark_id: number | null;
  selector: string | null;
  bbox: BBox | null;
  principle_id: string;
  severity: Severity;
  persona_impact: string;
  user_impact: string;
  evidence: string;
  concrete_fix: string;
  resolution_options: ResolutionOption[];
  source: "deterministic" | "vlm";
  viewport: string;
}

export interface AttentionNode {
  selector: string;
  mark_id: number | null;
  name: string;
  bbox: BBox;
  weight: number;
  tier: "high" | "medium" | "low";
  interactive: boolean;
  chroma: number;
  inHeader: boolean;
  inNav: boolean;
}

export interface AttentionReport {
  nodes: AttentionNode[];
  highAttentionCount: number;
  highAttentionGroups: number;
  primaryCtaSelector: string | null;
  primaryCtaRank: number | null;
  chromeWeight: number;
  contentWeight: number;
}

export interface LayoutRegion {
  id: string;
  role: RegionRole;
  priority: RegionPriority;
  bbox: BBox;
  selector: string;
  attention_share: number;
  element_count: number;
  label: string;
}

export interface ContextBrief {
  viewport: { name: string; width: number; height: number };
  archetype: PageArchetype;
  layout: {
    structure: string;
    regions: LayoutRegion[];
    primary_region: string | null;
    secondary_regions: string[];
  };
  attention_distribution: {
    high: Array<{
      mark_id: number | null;
      selector: string;
      name: string;
      weight: number;
    }>;
    medium_count: number;
    low_count: number;
    chrome_share: number;
    content_share: number;
  };
  persona: Persona | null;
  workflow: Workflow | null;
  user_goal: string;
  screen_intent: string;
  constitution: {
    preset: PresetName;
    budgets: Budgets;
    principle_ids: string[];
  };
  metrics_snapshot: {
    distinct_saturated_hues: number;
    header_action_count: number;
    whitespace_ratio: number;
    density: number;
    horizontal_overflow_px: number;
    color_entropy: number;
  };
  judgment_note: string;
}

export interface TimingReport {
  launchMs: number;
  loadMs: number;
  extractMs: number;
  layer1Ms: number;
  layer2Ms: number;
  annotateMs: number;
  vlmMs: number;
  interactiveMs: number;
  judgmentMs: number;
  totalMs: number;
}

export interface ReviewArtifacts {
  outDir: string;
  screenshotPath: string;
  somPath: string;
  annotatedPath: string;
  reportPath: string;
}

export type ColorSchemeOption = "light" | "dark" | "both";

export interface ReviewResult {
  target: string;
  viewport: { name: string; width: number; height: number };
  colorScheme: ColorSchemeOption;
  reflow: boolean;
  rtl: boolean;
  reducedMotion: boolean;
  deterministicOnly: boolean;
  vlmUsed: boolean;
  metrics: PageMetrics;
  attention: AttentionReport;
  marks: Mark[];
  findings: Finding[];
  objective_findings: Finding[];
  product_decisions: ProductDecision[];
  judgment: JudgmentReport;
  context_brief: ContextBrief;
  droppedVlmFindings: number;
  artifacts: ReviewArtifacts;
  timings: TimingReport;
  configPath: string | null;
  preset: PresetName;
  annotated_image_path: string;
  judgment_note: string;
}

export interface ContextResult {
  target: string;
  viewport: { name: string; width: number; height: number };
  context_brief: ContextBrief;
  marks: Mark[];
  metrics: PageMetrics;
  artifacts: Pick<ReviewArtifacts, "outDir" | "screenshotPath" | "somPath" | "annotatedPath">;
  timings: TimingReport;
  configPath: string | null;
  preset: PresetName;
  judgment_note: string;
}

export interface CompareResult {
  before: ReviewResult;
  after: ReviewResult;
  resolved: Finding[];
  introduced: Finding[];
  remaining: Finding[];
  pairwise: {
    winner: "before" | "after" | "tie" | "undetermined";
    rationale: string;
    source: "deterministic" | "vlm";
  };
  judgment_note: string;
}

export interface ReviewOptions {
  target: string;
  configPath?: string;
  cwd?: string;
  outDir?: string;
  viewport?: { name?: string; width: number; height: number };
  deterministicOnly?: boolean;
  allowRemote?: boolean;
  timeoutMs?: number;
  personaId?: string;
  workflowId?: string;
  interactive?: boolean;
  colorScheme?: ColorSchemeOption;
  reflow?: boolean;
  rtl?: boolean;
  reducedMotion?: boolean;
  clicks?: string[];
  waitFor?: string;
  graphPath?: string;
  navDepth?: number;
}

export const JUDGMENT_NOTE =
  "95% of UX judgment is objective and deterministic once salience, lattice, type, friction, topology, Gestalt grouping, spatial balance, OKLCH harmony, micro-typography, clutter, interaction safety, brand craft, eye-grabbing ergonomics, coupled failure modes, uncanny-feel geometry, and brand-design physics are conditioned on archetype and navigation depth. The remaining 5% is isolated as product_decisions for leads, including unlocked Product/Brand Vector choices. Team constitution stays in eyeline.config.yaml; optional locks live in eyeline.config.json.";

export function toVisualSeverity(severity: Severity): VisualSeverity {
  if (severity === "critical") return "critical";
  if (severity === "major") return "warning";
  return "info";
}
