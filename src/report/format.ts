import type { CompareResult, ContextResult, Finding, ProductDecision, ReviewResult } from "../types.js";

export function formatReview(result: ReviewResult): string {
  const lines = [
    `eyeline  ${result.target}`,
    `viewport ${result.viewport.name} ${result.viewport.width}x${result.viewport.height}  scheme ${result.colorScheme}${result.reflow ? "  reflow 200%" : ""}${result.rtl ? "  rtl" : ""}${result.reducedMotion ? "  reduced-motion" : ""}  preset ${result.preset}  archetype ${result.context_brief.archetype}  ${result.deterministicOnly ? "deterministic" : result.vlmUsed ? "vlm" : "deterministic"}`,
    `intent: ${result.context_brief.screen_intent}`,
    `goal: ${result.context_brief.user_goal}`,
    `hues ${result.metrics.distinctSaturatedHues}  header ${result.metrics.headerActionCount}  overflow ${result.metrics.horizontalOverflowPx}px  dom ${result.metrics.domNodeCount}  extract ${result.timings.extractMs}ms  judgment ${result.timings.judgmentMs}ms  total ${result.timings.totalMs}ms`,
    `math  H_norm ${result.judgment.salience.entropyNorm}  dominance ${result.judgment.salience.dominanceMargin}  lattice ${result.judgment.lattice.gridPx}px residual ${result.judgment.lattice.residualNorm}  type inversions ${result.judgment.typography.inversions}  Hick ${result.judgment.friction.maxHickBits}b  chrome/content ${result.judgment.friction.chromeToContent}`,
    "",
    "objective_findings (95%)",
    formatFindings(result.objective_findings),
    "",
    "product_decisions (5%)",
    formatProductDecisions(result.product_decisions),
    "",
    `annotated: ${result.annotated_image_path}`,
    result.judgment_note,
  ];
  return lines.join("\n");
}

export function formatContext(result: ContextResult): string {
  const brief = result.context_brief;
  return [
    `eyeline context  ${result.target}`,
    `archetype: ${brief.archetype}`,
    `structure: ${brief.layout.structure}`,
    `primary region: ${brief.layout.primary_region ?? "unknown"}`,
    `persona: ${brief.persona ? `${brief.persona.id} / ${brief.persona.state}` : "none"}`,
    `goal: ${brief.user_goal}`,
    `intent: ${brief.screen_intent}`,
    `high attention: ${brief.attention_distribution.high.map((node) => `${node.name} (${node.weight})`).join("; ") || "none"}`,
    `chrome/content: ${brief.attention_distribution.chrome_share}/${brief.attention_distribution.content_share}`,
    result.judgment_note,
  ].join("\n");
}

export function formatCompare(result: CompareResult): string {
  return [
    `eyeline compare`,
    `winner: ${result.pairwise.winner} (${result.pairwise.source})`,
    result.pairwise.rationale,
    `resolved ${result.resolved.length}  introduced ${result.introduced.length}  remaining ${result.remaining.length}`,
    `before product_decisions ${result.before.product_decisions.length}  after product_decisions ${result.after.product_decisions.length}`,
    `before: ${result.before.annotated_image_path}`,
    `after: ${result.after.annotated_image_path}`,
    result.judgment_note,
  ].join("\n");
}

export function formatFindings(findings: Finding[]): string {
  if (findings.length === 0) return "No findings.";
  return findings
    .map((finding) => {
      const mark = finding.mark_id ? `[#${finding.mark_id}] ` : "";
      const options = finding.resolution_options
        .map((option) => `    - ${option.summary} Tradeoff: ${option.tradeoff}`)
        .join("\n");
      return `${finding.severity.toUpperCase()} ${mark}${finding.principle_id}\n  ${finding.evidence}\n  impact: ${finding.user_impact}\n  options:\n${options}`;
    })
    .join("\n\n");
}

export function formatProductDecisions(decisions: ProductDecision[]): string {
  if (decisions.length === 0) return "No product decisions.";
  return decisions
    .map((decision) => {
      const options = decision.options.map((option) => `    - ${option.label} Tradeoff: ${option.tradeoff}`).join("\n");
      const lock = decision.lock_snippet ? `\n  lock: ${decision.lock_snippet}` : "";
      return `${decision.id}  ${decision.title}\n  metric: ${decision.metric.name}=${decision.metric.value}${decision.metric.unit}\n  ${decision.evidence}${lock}\n  options:\n${options}`;
    })
    .join("\n\n");
}

export function findingsTable(findings: Finding[]): string {
  const header = "| severity | mark | principle | selector | fix |";
  const sep = "|---|---|---|---|---|";
  const rows = findings.map((finding) => {
    const fix = finding.resolution_options[0]?.summary ?? finding.concrete_fix;
    return `| ${finding.severity} | ${finding.mark_id ?? ""} | ${finding.principle_id} | ${finding.selector ?? ""} | ${fix.replace(/\|/g, "/")} |`;
  });
  return [header, sep, ...rows].join("\n");
}
