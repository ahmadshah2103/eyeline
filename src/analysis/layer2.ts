import { inferArchetype, isDenseArchetype } from "../context/archetype.js";
import { attachGuidance } from "../guidance/options.js";
import type {
  AttentionNode,
  AttentionReport,
  ExtractedNode,
  Finding,
  Mark,
  PageSnapshot,
  Persona,
  UxConfig,
  Workflow,
} from "../types.js";
import { area, centerDistance } from "./geometry.js";

export function analyzeAttention(snapshot: PageSnapshot, workflow: Workflow | null): AttentionReport {
  const viewportArea = Math.max(1, snapshot.viewport.width * snapshot.viewport.height);
  const scored = snapshot.nodes
    .filter((node) => isAttentionObject(node))
    .map((node) => ({ node, weight: visualWeight(node, snapshot, viewportArea) }))
    .sort((a, b) => b.weight - a.weight);

  const maxWeight = scored[0]?.weight ?? 0;
  const highCut = Math.max(0.045, maxWeight * 0.58);
  const mediumCut = Math.max(0.02, maxWeight * 0.32);

  const nodes: AttentionNode[] = scored.map(({ node, weight }) => ({
    selector: node.selector,
    mark_id: null,
    name: node.name || node.text || node.tag,
    bbox: node.bbox,
    weight: Number(weight.toFixed(4)),
    tier: weight >= highCut && isHighAttentionCandidate(node) ? "high" : weight >= mediumCut ? "medium" : "low",
    interactive: node.interactive,
    chroma: node.chroma,
    inHeader: node.inHeader,
    inNav: node.inNav,
  }));

  const high = nodes.filter((node) => node.tier === "high");
  const primary = findPrimaryCta(snapshot.nodes, workflow);
  const ranked = nodes.findIndex((node) => primary && node.selector === primary.selector);

  const chromeWeight = nodes
    .filter((node) => node.inHeader || node.inNav)
    .reduce((sum, node) => sum + node.weight, 0);
  const contentWeight = nodes
    .filter((node) => !node.inHeader && !node.inNav)
    .reduce((sum, node) => sum + node.weight, 0);

  return {
    nodes,
    highAttentionCount: high.length,
    highAttentionGroups: countGroups(high),
    primaryCtaSelector: primary?.selector ?? null,
    primaryCtaRank: ranked >= 0 ? ranked + 1 : null,
    chromeWeight: Number(chromeWeight.toFixed(4)),
    contentWeight: Number(contentWeight.toFixed(4)),
  };
}

export function runLayer2(input: {
  snapshot: PageSnapshot;
  attention: AttentionReport;
  config: UxConfig;
  persona: Persona | null;
  workflow: Workflow | null;
  viewportName: string;
  enforcePrimaryCta?: boolean;
  workflowExplicit?: boolean;
}): Finding[] {
  const { attention, config, persona, workflow, viewportName, snapshot } = input;
  const archetype = inferArchetype(snapshot);
  const skipHierarchyNoise = isDenseArchetype(archetype);
  const findings: Finding[] = [];
  let seq = 1;
  const push = (
    partial: Omit<Finding, "resolution_options" | "user_impact" | "persona_impact" | "concrete_fix" | "source" | "viewport" | "id">,
  ) => {
    findings.push(
      attachGuidance(
        {
          ...partial,
          id: `a${seq++}`,
          source: "deterministic",
          viewport: viewportName,
        },
        config,
        persona,
        workflow,
      ),
    );
  };

  const highCtas = attention.nodes.filter((node) => node.tier === "high" && node.interactive);
  const maxHigh = workflow?.max_competing_high_attention ?? config.budgets.max_high_attention_elements;

  if (!skipHierarchyNoise && attention.highAttentionGroups > highBudget(config, archetype)) {
    const top = attention.nodes.find((node) => node.tier === "high");
    push({
      mark_id: null,
      selector: top?.selector ?? "body",
      bbox: top?.bbox ?? null,
      principle_id: "attention.single-high",
      severity: "major",
      evidence: `${attention.highAttentionGroups} high-attention groups detected (budget ${config.budgets.max_high_attention_elements}). Top: ${attention.nodes
        .filter((node) => node.tier === "high")
        .slice(0, 4)
        .map((node) => node.name)
        .join("; ")}.`,
    });
  }

  if (!skipHierarchyNoise && highCtas.length > Math.max(maxHigh, archetype === "landing" ? 2 : maxHigh)) {
    const top = highCtas[0]!;
    push({
      mark_id: null,
      selector: top.selector,
      bbox: top.bbox,
      principle_id: "attention.competing-cta",
      severity: "major",
      evidence: `${highCtas.length} interactive elements share the high-attention tier: ${highCtas
        .slice(0, 5)
        .map((node) => node.name)
        .join("; ")}.`,
    });
  }

  const dashboardDefault = archetype === "app_dashboard" && !input.workflowExplicit;
  if (workflow?.primary_cta && input.enforcePrimaryCta !== false && !dashboardDefault) {
    const match = findPrimaryCta(snapshot.nodes, workflow);
    const repeats = match ? countCtaMatches(snapshot.nodes, workflow.primary_cta) : 0;
    if (match && repeats === 1) {
      const rank = attention.primaryCtaRank;
      const node = attention.nodes.find((candidate) => candidate.selector === match.selector);
      if (!node || rank === null || rank > 3 || (node.tier === "low" && rank > 1)) {
        push({
          mark_id: null,
          selector: match.selector,
          bbox: match.bbox,
          principle_id: "attention.weak-primary-cta",
          severity: "major",
          evidence: `Expected primary CTA "${workflow.primary_cta}" ranked ${rank ?? "unranked"} with tier ${node?.tier ?? "none"}.`,
        });
      }
    }
  }

  if (!skipHierarchyNoise && attention.contentWeight > 0 && attention.chromeWeight > attention.contentWeight * 1.15 && attention.chromeWeight > 0.4) {
    const chrome = attention.nodes.find((node) => node.inHeader || node.inNav);
    push({
      mark_id: null,
      selector: chrome?.selector ?? "header",
      bbox: chrome?.bbox ?? null,
      principle_id: "attention.noisy-chrome",
      severity: "minor",
      evidence: `Chrome attention ${attention.chromeWeight.toFixed(2)} exceeds content ${attention.contentWeight.toFixed(2)}.`,
    });
  }

  return findings;
}

export function assignMarks(snapshot: PageSnapshot, attention: AttentionReport, findings: Finding[]): Mark[] {
  const attentionBySelector = new Map(attention.nodes.map((node) => [node.selector, node]));
  const findingSelectors = new Set(findings.map((finding) => finding.selector).filter((value): value is string => Boolean(value)));
  const candidates = snapshot.nodes.filter((node) => {
    const scored = attentionBySelector.get(node.selector);
    return (
      node.interactive ||
      node.heading ||
      findingSelectors.has(node.selector) ||
      scored?.tier === "high" ||
      scored?.tier === "medium"
    );
  });

  const unique: ExtractedNode[] = [];
  const seen = new Set<string>();
  const prioritized = [
    ...candidates.filter((node) => findingSelectors.has(node.selector)),
    ...candidates.filter((node) => !findingSelectors.has(node.selector)),
  ];
  for (const node of prioritized.sort((a, b) => a.bbox.y - b.bbox.y || a.bbox.x - b.bbox.x)) {
    if (seen.has(node.selector)) continue;
    seen.add(node.selector);
    unique.push(node);
    if (unique.length >= 40) break;
  }
  unique.sort((a, b) => a.bbox.y - b.bbox.y || a.bbox.x - b.bbox.x);

  return unique.map((node, index) => {
    const scored = attentionBySelector.get(node.selector);
    return {
      mark_id: index + 1,
      selector: node.selector,
      bbox: node.bbox,
      name: node.name || node.text || node.tag,
      role: node.role,
      interactive: node.interactive,
      attention: scored?.weight ?? 0,
      attention_tier: scored?.tier ?? "low",
    };
  });
}

export function bindMarks(findings: Finding[], marks: Mark[], attention: AttentionReport): {
  findings: Finding[];
  attention: AttentionReport;
} {
  const bySelector = new Map(marks.map((mark) => [mark.selector, mark]));
  const boundFindings = findings.map((finding) => {
    const mark = finding.selector ? bySelector.get(finding.selector) : undefined;
    const markId = mark?.mark_id ?? finding.mark_id;
    return {
      ...finding,
      mark_id: markId,
      bbox: finding.bbox ?? mark?.bbox ?? null,
      resolution_options: finding.resolution_options.map((option) => ({
        ...option,
        mark_id: option.mark_id ?? markId,
        selector: option.selector ?? finding.selector,
      })),
    };
  });
  const boundAttention: AttentionReport = {
    ...attention,
    nodes: attention.nodes.map((node) => ({
      ...node,
      mark_id: bySelector.get(node.selector)?.mark_id ?? null,
    })),
  };
  return { findings: boundFindings, attention: boundAttention };
}

function highBudget(config: UxConfig, archetype: ReturnType<typeof inferArchetype>): number {
  if (archetype === "landing") return Math.max(config.budgets.max_high_attention_elements, 3);
  return config.budgets.max_high_attention_elements;
}

function visualWeight(node: ExtractedNode, snapshot: PageSnapshot, viewportArea: number): number {
  const areaScore = node.interactive
    ? Math.min(1.8, Math.max(0.42, area(node.bbox) / (viewportArea * 0.01)))
    : Math.min(1.6, area(node.bbox) / (viewportArea * 0.05));
  const contrastScore = node.contrastRatio ? Math.min(1, (node.contrastRatio - 1) / 10) : 0.35;
  const chromaScore = node.chroma;
  const elevation = 0.35 + (node.boxShadow && node.boxShadow !== "none" ? 0.35 : 0) + Math.min(0.3, node.zIndex / 20);
  const typeScore = Math.min(1.8, Math.max(0.6, node.fontSize / 16)) * Math.min(1.5, Math.max(0.75, node.fontWeight / 400));
  const centrality = 1 - 0.35 * centerDistance(node.bbox, snapshot.viewport);
  const fillBoost = node.interactive && node.chroma >= 0.35 ? 1.25 : 1;
  return areaScore * (0.35 + 0.65 * contrastScore) * (0.35 + 0.65 * chromaScore) * elevation * typeScore * centrality * fillBoost;
}

function isAttentionObject(node: ExtractedNode): boolean {
  return node.interactive || node.heading || node.tag === "img" || node.chroma >= 0.4 || node.tag === "button";
}

function isHighAttentionCandidate(node: ExtractedNode): boolean {
  if (node.interactive && node.chroma >= 0.32) return true;
  if (node.chroma >= 0.5 && area(node.bbox) > 2400) return true;
  if (node.interactive && node.fontWeight >= 600 && node.chroma >= 0.2) return true;
  return false;
}

function findPrimaryCta(nodes: ExtractedNode[], workflow: Workflow | null): ExtractedNode | null {
  if (!workflow?.primary_cta) return null;
  const needle = workflow.primary_cta.toLowerCase();
  return (
    nodes.find((node) => node.interactive && (node.name.toLowerCase().includes(needle) || node.text.toLowerCase().includes(needle))) ??
    null
  );
}

function countCtaMatches(nodes: ExtractedNode[], label: string): number {
  const needle = label.toLowerCase();
  return nodes.filter((node) => node.interactive && (node.name.toLowerCase().includes(needle) || node.text.toLowerCase().includes(needle))).length;
}

function countGroups(high: AttentionNode[]): number {
  if (high.length === 0) return 0;
  const groups: AttentionNode[][] = [];
  for (const node of high) {
    const group = groups.find((members) => members.some((member) => nearby(member, node)));
    if (group) group.push(node);
    else groups.push([node]);
  }
  return groups.length;
}

function nearby(a: AttentionNode, b: AttentionNode): boolean {
  const dx = a.bbox.x + a.bbox.width / 2 - (b.bbox.x + b.bbox.width / 2);
  const dy = a.bbox.y + a.bbox.height / 2 - (b.bbox.y + b.bbox.height / 2);
  return Math.hypot(dx, dy) < 96;
}
