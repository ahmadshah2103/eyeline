import { inferArchetype, isDenseArchetype } from "../context/archetype.js";
import { attachGuidance } from "../guidance/options.js";
import type {
  ExtractedNode,
  Finding,
  PageArchetype,
  PageMetrics,
  PageSnapshot,
  Persona,
  UxConfig,
  Workflow,
} from "../types.js";
import { iou } from "./geometry.js";

const FINDING_CAP = 8;

export function runLayer1(input: {
  snapshot: PageSnapshot;
  metrics: PageMetrics;
  config: UxConfig;
  persona: Persona | null;
  workflow: Workflow | null;
  viewportName: string;
  axeContrastSelectors: string[];
}): Finding[] {
  const { snapshot, metrics, config, persona, workflow, viewportName } = input;
  const archetype = inferArchetype(snapshot);
  const mobile = snapshot.viewport.width <= 480;
  const minTarget = mobile ? Math.max(44, config.budgets.min_touch_target) : config.budgets.min_touch_target;
  const compactTarget = mobile ? 24 : config.budgets.min_touch_target;
  const minFont = mobile ? Math.max(12, config.budgets.min_font_size) : config.budgets.min_font_size;
  const findings: Finding[] = [];
  let seq = 1;
  const nextId = () => `d${seq++}`;

  const push = (
    partial: Omit<Finding, "resolution_options" | "user_impact" | "persona_impact" | "concrete_fix" | "source" | "viewport" | "id"> & {
      id?: string;
    },
  ) => {
    findings.push(
      attachGuidance(
        {
          id: partial.id ?? nextId(),
          mark_id: partial.mark_id,
          selector: partial.selector,
          bbox: partial.bbox,
          principle_id: partial.principle_id,
          severity: partial.severity,
          evidence: partial.evidence,
          source: "deterministic",
          viewport: viewportName,
        },
        config,
        persona,
        workflow,
      ),
    );
  };

  if (metrics.horizontalOverflowPx > 2) {
    push({
      mark_id: null,
      selector: "html",
      bbox: { x: 0, y: 0, width: snapshot.viewport.width, height: snapshot.viewport.height },
      principle_id: "layout.horizontal-overflow",
      severity: "major",
      evidence: `Document is ${metrics.horizontalOverflowPx}px wider than the ${snapshot.viewport.width}px viewport.`,
    });
  }

  if (!isDenseArchetype(archetype) && metrics.distinctSaturatedHues > hueBudget(config, archetype)) {
    push({
      mark_id: null,
      selector: "body",
      bbox: { x: 0, y: 0, width: snapshot.viewport.width, height: snapshot.viewport.height },
      principle_id: "color.saturated-hue-budget",
      severity: "major",
      evidence: `Detected ${metrics.distinctSaturatedHues} distinct UI saturated hues (budget ${hueBudget(config, archetype)}). Buckets: ${metrics.saturatedHueBuckets.join(", ") || "none"}.`,
    });
  }

  if (
    !isDenseArchetype(archetype) &&
    metrics.colorEntropy > config.budgets.max_color_entropy &&
    metrics.distinctSaturatedHues > hueBudget(config, archetype)
  ) {
    push({
      mark_id: null,
      selector: "body",
      bbox: { x: 0, y: 0, width: snapshot.viewport.width, height: snapshot.viewport.height },
      principle_id: "color.entropy",
      severity: "minor",
      evidence: `Screenshot color entropy is ${metrics.colorEntropy} (budget ${config.budgets.max_color_entropy}) with ${metrics.uniqueColorCount} quantized colors.`,
    });
  }

  const headerBudget = headerActionBudget(config, archetype);
  if (!isDenseArchetype(archetype) && metrics.headerActionCount > headerBudget) {
    const headerNode = snapshot.nodes.find((node) => node.tag === "header" || node.role === "banner");
    push({
      mark_id: null,
      selector: headerNode?.selector ?? "header",
      bbox: headerNode?.bbox ?? null,
      principle_id: "chrome.header-overload",
      severity: archetype === "landing" ? "minor" : "major",
      evidence: `Header exposes ${metrics.headerActionCount} actions (budget ${headerBudget} for ${archetype}).`,
    });
  }

  if (!isDenseArchetype(archetype) && metrics.density > config.budgets.max_density) {
    push({
      mark_id: null,
      selector: "body",
      bbox: { x: 0, y: 0, width: snapshot.viewport.width, height: snapshot.viewport.height },
      principle_id: "density.budget",
      severity: "minor",
      evidence: `Visible density ${metrics.density.toFixed(2)} exceeds budget ${config.budgets.max_density} (whitespace ${metrics.whitespaceRatio.toFixed(2)}).`,
    });
  }

  const contrastSeen = new Set<string>();
  const uncertainSeen = new Set<string>();
  for (const node of snapshot.nodes) {
    if (node.behindModal) continue;
    if (node.occluded && (node.heading || node.interactive) && !node.disabled && !isSkipName(node)) {
      push({
        mark_id: null,
        selector: node.selector,
        bbox: node.bbox,
        principle_id: "layout.occlusion",
        severity: "major",
        evidence: `"${node.name || node.text}" is overlapped by ${node.occludedBy ?? "fixed/sticky chrome"} at the hit-test point.`,
      });
    }
    if (
      node.contrastRatio !== null &&
      node.contrastRatio + 0.05 < config.budgets.min_contrast &&
      hasReadableText(node) &&
      node.hasDirectText &&
      node.opacity >= 0.45 &&
      !node.occluded &&
      !node.paintBuried
    ) {
      if (node.contrastUncertain) {
        if (!isPunctuationOnly(node) && node.tag !== "sup" && !uncertainSeen.has(node.selector) && uncertainSeen.size < 4) {
          uncertainSeen.add(node.selector);
          push({
            mark_id: null,
            selector: node.selector,
            bbox: node.bbox,
            principle_id: "a11y.contrast.needs-visual-check",
            severity: "minor",
            evidence: `"${node.name || node.text}" sits over a gradient, image, video, or canvas; deterministic contrast is ${node.contrastRatio}:1 and needs a visual check.`,
          });
        }
      } else if (hasReadableText(node) && !isPunctuationOnly(node) && !node.disabled) {
        contrastSeen.add(node.selector);
        push({
          mark_id: null,
          selector: node.selector,
          bbox: node.bbox,
          principle_id: "a11y.contrast.aa",
          severity: node.contrastRatio < 3 ? "critical" : "major",
          evidence: `"${node.name || node.text}" contrast ${node.contrastRatio}:1 is below ${config.budgets.min_contrast}:1.`,
        });
      }
    }
    if (node.clippedText && !node.paintBuried && !isSkipName(node) && node.bbox.height >= 8 && node.bbox.width >= 8) {
      push({
        mark_id: null,
        selector: node.selector,
        bbox: node.bbox,
        principle_id: "layout.text-clip",
        severity: "major",
        evidence: `"${node.name || node.text}" is clipped (overflow ${node.overflowX}/${node.overflowY}, text-overflow ${node.textOverflow}).`,
      });
    }
    const targetFloor = mobile && !node.primaryControl ? compactTarget : minTarget;
    if (!node.paintBuried && shouldCheckTarget(node, archetype) && (node.bbox.width < targetFloor || node.bbox.height < targetFloor)) {
      push({
        mark_id: null,
        selector: node.selector,
        bbox: node.bbox,
        principle_id: "a11y.target-size",
        severity: node.bbox.width < 16 || node.bbox.height < 16 ? "major" : mobile ? "major" : "minor",
        evidence: `Hit target ${Math.round(node.bbox.width)}×${Math.round(node.bbox.height)}px is below ${targetFloor}px${mobile ? (node.primaryControl ? " mobile touch" : " compact mobile") : " desktop pointer"} minimum.`,
      });
    }
    if (!node.paintBuried && !node.decorative && node.hasDirectText && node.fontSize + 0.1 < minFont && node.bbox.height >= 8 && !node.inlineLink) {
      push({
        mark_id: null,
        selector: node.selector,
        bbox: node.bbox,
        principle_id: "type.min-size",
        severity: "minor",
        evidence: `Font size ${node.fontSize}px is below ${minFont}px${mobile ? " mobile body-text" : ""} minimum.`,
      });
    }
  }

  if (mobile && !isDenseArchetype(archetype)) {
    const controls = snapshot.nodes.filter((node) => shouldCheckTarget(node, archetype) && node.primaryControl).slice(0, 48);
    for (let i = 0; i < controls.length; i += 1) {
      for (let j = i + 1; j < controls.length; j += 1) {
        const a = controls[i]!;
        const b = controls[j]!;
        if (a.behindModal || b.behindModal) continue;
        const gap = gapBetween(a, b);
        if (gap >= 0 && gap < 8 && (a.bbox.height < 44 || b.bbox.height < 44)) {
          push({
            mark_id: null,
            selector: a.selector,
            bbox: a.bbox,
            principle_id: "layout.mobile-spacing",
            severity: "minor",
            evidence: `${a.selector} and ${b.selector} are ${gap.toFixed(1)}px apart on a mobile viewport.`,
          });
        }
      }
    }
  }

  for (const selector of input.axeContrastSelectors) {
    if (contrastSeen.has(selector) || uncertainSeen.has(selector)) continue;
    const node = snapshot.nodes.find((candidate) => candidate.selector === selector);
    if (!node || node.contrastUncertain || node.occluded || node.paintBuried || !node.hasDirectText || node.disabled) continue;
    push({
      mark_id: null,
      selector,
      bbox: node.bbox,
      principle_id: "a11y.contrast.aa",
      severity: "major",
      evidence: `axe-core color-contrast violation on ${selector}.`,
    });
  }

  const interactive = snapshot.nodes.filter((node) => node.interactive && !node.inlineLink && !node.decorative);
  for (let i = 0; i < interactive.length; i += 1) {
    for (let j = i + 1; j < interactive.length; j += 1) {
      const a = interactive[i]!;
      const b = interactive[j]!;
      if (a.behindModal || b.behindModal) continue;
      if (containsBox(a.bbox, b.bbox) || containsBox(b.bbox, a.bbox)) continue;
      if (iou(a.bbox, b.bbox) >= 0.55) {
        push({
          mark_id: null,
          selector: a.selector,
          bbox: a.bbox,
          principle_id: "layout.overlap-interactive",
          severity: "critical",
          evidence: `${a.selector} overlaps ${b.selector} (IoU ${iou(a.bbox, b.bbox).toFixed(2)}).`,
        });
      }
    }
  }

  return capFindings(dedupe(findings));
}

function shouldCheckTarget(node: ExtractedNode, archetype: PageArchetype): boolean {
  if (!node.interactive || node.inlineLink || node.decorative || node.disabled) return false;
  if (node.inFooter && node.tag === "a" && !node.primaryControl) return false;
  if (isDenseArchetype(archetype) && node.tag === "a" && node.bbox.height < 28 && node.bbox.width > 40) return false;
  if (node.bbox.width < 12 && node.bbox.height < 12) return false;
  return true;
}

function hasReadableText(node: ExtractedNode): boolean {
  return Boolean((node.name || node.text).trim()) && node.bbox.width >= 8 && node.bbox.height >= 8;
}

function isPunctuationOnly(node: ExtractedNode): boolean {
  const text = (node.name || node.text).trim();
  return text.length <= 2 && /^[\d.)\-:|/\\→←↑↓•·]+$/.test(text);
}

function isSkipName(node: ExtractedNode): boolean {
  const name = (node.name || node.text).toLowerCase();
  return (
    name.includes("skip to") ||
    name.includes("jump to content") ||
    name.includes("إذهب الى المحتوى") ||
    name.includes("اذهب الى المحتوى") ||
    name.includes("تخطي إلى المحتوى") ||
    name.includes("דלג לתוכן")
  );
}

function hueBudget(config: UxConfig, archetype: PageArchetype): number {
  if (archetype === "landing") return Math.max(config.budgets.max_distinct_saturated_hues, 4);
  return config.budgets.max_distinct_saturated_hues;
}

function headerActionBudget(config: UxConfig, archetype: PageArchetype): number {
  if (archetype === "landing" || archetype === "article_docs") return Math.max(config.budgets.max_header_actions, 10);
  if (archetype === "dense_reference") return Math.max(config.budgets.max_header_actions, 12);
  return config.budgets.max_header_actions;
}

function containsBox(outer: ExtractedNode["bbox"], inner: ExtractedNode["bbox"]): boolean {
  return (
    inner.x >= outer.x - 1 &&
    inner.y >= outer.y - 1 &&
    inner.x + inner.width <= outer.x + outer.width + 1 &&
    inner.y + inner.height <= outer.y + outer.height + 1
  );
}

function gapBetween(a: ExtractedNode, b: ExtractedNode): number {
  const dx = Math.max(0, Math.max(a.bbox.x, b.bbox.x) - Math.min(a.bbox.x + a.bbox.width, b.bbox.x + b.bbox.width));
  const dy = Math.max(0, Math.max(a.bbox.y, b.bbox.y) - Math.min(a.bbox.y + a.bbox.height, b.bbox.y + b.bbox.height));
  if (dx === 0 && dy === 0) return -1;
  if (dx === 0) return dy;
  if (dy === 0) return dx;
  return Math.hypot(dx, dy);
}

function dedupe(findings: Finding[]): Finding[] {
  const seen = new Set<string>();
  const out: Finding[] = [];
  for (const finding of findings) {
    const key = `${finding.principle_id}|${finding.selector}|${finding.evidence}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(finding);
  }
  return out;
}

function capFindings(findings: Finding[]): Finding[] {
  const counts = new Map<string, number>();
  const out: Finding[] = [];
  const overflow = new Map<string, number>();
  for (const finding of findings) {
    const count = counts.get(finding.principle_id) ?? 0;
    if (count >= FINDING_CAP) {
      overflow.set(finding.principle_id, (overflow.get(finding.principle_id) ?? 0) + 1);
      continue;
    }
    counts.set(finding.principle_id, count + 1);
    out.push(finding);
  }
  for (const [principle, extra] of overflow) {
    const sample = findings.find((finding) => finding.principle_id === principle);
    if (!sample) continue;
    out.push({
      ...sample,
      id: `${sample.id}-more`,
      evidence: `${extra} additional ${principle} findings were grouped to keep the report actionable.`,
      severity: "minor",
    });
  }
  return out;
}
