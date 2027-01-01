import type {
  AttentionReport,
  ContextBrief,
  ExtractedRegion,
  LayoutRegion,
  PageMetrics,
  PageSnapshot,
  Persona,
  RegionPriority,
  UxConfig,
  Workflow,
} from "../types.js";
import { JUDGMENT_NOTE } from "../types.js";
import { area, intersectionArea } from "../analysis/geometry.js";
import { inferArchetype } from "./archetype.js";

export function matchPersona(config: UxConfig, personaId?: string): Persona | null {
  if (personaId) return config.personas.find((persona) => persona.id === personaId) ?? config.personas[0] ?? null;
  return config.personas[0] ?? null;
}

export function matchWorkflow(config: UxConfig, workflowId?: string, route?: string): Workflow | null {
  if (workflowId) return config.workflows.find((workflow) => workflow.id === workflowId) ?? config.workflows[0] ?? null;
  if (route) {
    const matched = config.workflows.find((workflow) => workflow.route && route.includes(workflow.route));
    if (matched) return matched;
  }
  return config.workflows[0] ?? null;
}

export function buildContextBrief(input: {
  snapshot: PageSnapshot;
  metrics: PageMetrics;
  attention: AttentionReport;
  config: UxConfig;
  persona: Persona | null;
  workflow: Workflow | null;
  viewport: { name: string; width: number; height: number };
}): ContextBrief {
  const regions = classifyRegions(input.snapshot.regions, input.attention);
  const primary = regions.find((region) => region.priority === "primary") ?? null;
  const secondary = regions.filter((region) => region.priority === "secondary").map((region) => region.id);
  const totalWeight = Math.max(
    0.0001,
    input.attention.chromeWeight + input.attention.contentWeight,
  );
  const high = input.attention.nodes
    .filter((node) => node.tier === "high")
    .slice(0, 8)
    .map((node) => ({
      mark_id: node.mark_id,
      selector: node.selector,
      name: node.name,
      weight: node.weight,
    }));

  const screenIntent = inferIntent(input.snapshot, input.workflow, primary);
  const userGoal =
    input.workflow && input.persona
      ? `${input.persona.role} in ${input.persona.state} is trying to ${input.persona.primary_goal} Primary action: ${input.workflow.primary_cta}.`
      : input.persona?.primary_goal ?? screenIntent;

  return {
    viewport: input.viewport,
    archetype: inferArchetype(input.snapshot),
    layout: {
      structure: regions.map((region) => region.role).join(" / ") || "single-column",
      regions,
      primary_region: primary?.id ?? null,
      secondary_regions: secondary,
    },
    attention_distribution: {
      high,
      medium_count: input.attention.nodes.filter((node) => node.tier === "medium").length,
      low_count: input.attention.nodes.filter((node) => node.tier === "low").length,
      chrome_share: Number((input.attention.chromeWeight / totalWeight).toFixed(3)),
      content_share: Number((input.attention.contentWeight / totalWeight).toFixed(3)),
    },
    persona: input.persona,
    workflow: input.workflow,
    user_goal: userGoal,
    screen_intent: screenIntent,
    constitution: {
      preset: input.config.preset,
      budgets: input.config.budgets,
      principle_ids: input.config.principles.map((principle) => principle.id),
    },
    metrics_snapshot: {
      distinct_saturated_hues: input.metrics.distinctSaturatedHues,
      header_action_count: input.metrics.headerActionCount,
      whitespace_ratio: input.metrics.whitespaceRatio,
      density: input.metrics.density,
      horizontal_overflow_px: input.metrics.horizontalOverflowPx,
      color_entropy: input.metrics.colorEntropy,
    },
    judgment_note: JUDGMENT_NOTE,
  };
}

function classifyRegions(regions: ExtractedRegion[], attention: AttentionReport): LayoutRegion[] {
  return regions.map((region, index) => {
    const weight = attention.nodes
      .filter((node) => intersectionArea(node.bbox, region.bbox) > area(node.bbox) * 0.5)
      .reduce((sum, node) => sum + node.weight, 0);
    const total = Math.max(
      0.0001,
      attention.nodes.reduce((sum, node) => sum + node.weight, 0),
    );
    return {
      id: `${region.role}-${index + 1}`,
      role: region.role,
      priority: priorityFor(region.role),
      bbox: region.bbox,
      selector: region.selector,
      attention_share: Number((weight / total).toFixed(3)),
      element_count: region.elementCount,
      label: region.label,
    };
  });
}

function priorityFor(role: ExtractedRegion["role"]): RegionPriority {
  if (role === "main") return "primary";
  if (role === "aside" || role === "banner") return "secondary";
  if (role === "header" || role === "nav" || role === "sidebar" || role === "footer") return "chrome";
  return "secondary";
}

function inferIntent(snapshot: PageSnapshot, workflow: Workflow | null, primary: LayoutRegion | null): string {
  const heading = snapshot.h1 || snapshot.title || "Untitled screen";
  const region = primary?.label ?? "the main region";
  if (workflow) {
    return `${heading}: ${region} should help the user complete "${workflow.primary_cta}".`;
  }
  return `${heading}: infer the primary task from ${region}.`;
}
