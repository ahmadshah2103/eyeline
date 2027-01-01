import { reviewTarget } from "./pipeline.js";
import { JUDGMENT_NOTE, type CompareResult, type Finding, type ReviewOptions } from "./types.js";
import { runVlmPairwise } from "./vlm/critic.js";
import { readFile } from "node:fs/promises";

export async function compareTargets(
  before: string,
  after: string,
  options: Omit<ReviewOptions, "target"> = {},
): Promise<CompareResult> {
  const beforeResult = await reviewTarget({
    ...options,
    target: before,
    ...(options.outDir ? { outDir: `${options.outDir}/before` } : {}),
  });
  const afterResult = await reviewTarget({
    ...options,
    target: after,
    ...(options.outDir ? { outDir: `${options.outDir}/after` } : {}),
  });

  const beforeKeys = new Map(beforeResult.findings.map((finding) => [findingKey(finding), finding]));
  const afterKeys = new Map(afterResult.findings.map((finding) => [findingKey(finding), finding]));
  const resolved = [...beforeKeys.entries()].filter(([key]) => !afterKeys.has(key)).map(([, finding]) => finding);
  const introduced = [...afterKeys.entries()].filter(([key]) => !beforeKeys.has(key)).map(([, finding]) => finding);
  const remaining = [...afterKeys.entries()].filter(([key]) => beforeKeys.has(key)).map(([, finding]) => finding);

  const beforeScore = severityScore(beforeResult.findings);
  const afterScore = severityScore(afterResult.findings);
  let winner: CompareResult["pairwise"]["winner"] = "tie";
  if (afterScore < beforeScore) winner = "after";
  else if (beforeScore < afterScore) winner = "before";

  const goodhart = goodhartRegression(beforeResult, afterResult);
  if (goodhart) winner = "before";

  let pairwise: CompareResult["pairwise"] = {
    winner,
    rationale: goodhart
      ? `${goodhart} Deterministic severity score moved from ${beforeScore} to ${afterScore}.`
      : `Deterministic severity score moved from ${beforeScore} to ${afterScore}. Resolved ${resolved.length}, introduced ${introduced.length}.`,
    source: "deterministic",
  };

  if (!options.deterministicOnly) {
    const vlm = await runVlmPairwise({
      beforePng: await readFile(beforeResult.artifacts.screenshotPath),
      afterPng: await readFile(afterResult.artifacts.screenshotPath),
    });
    if (vlm) {
      pairwise = { winner: vlm.winner, rationale: vlm.rationale, source: "vlm" };
    }
  }

  return {
    before: beforeResult,
    after: afterResult,
    resolved,
    introduced,
    remaining,
    pairwise,
    judgment_note: JUDGMENT_NOTE,
  };
}

function findingKey(finding: Finding): string {
  return `${finding.principle_id}|${finding.selector ?? ""}|${finding.mark_id ?? ""}`;
}

function severityScore(findings: Finding[]): number {
  return findings.reduce((sum, finding) => sum + (finding.severity === "critical" ? 5 : finding.severity === "major" ? 3 : 1), 0);
}

function goodhartRegression(before: CompareResult["before"], after: CompareResult["after"]): string | null {
  const beforeInteractive = before.metrics.interactiveCount;
  const afterInteractive = after.metrics.interactiveCount;
  const beforeVisible = before.metrics.visibleNodeCount;
  const afterVisible = after.metrics.visibleNodeCount;
  const keptPrimary = keepsPrimaryTask(before, after);
  if (!keptPrimary && beforeInteractive >= 3 && afterInteractive <= Math.max(1, Math.floor(beforeInteractive * 0.6))) {
    return `After hid or removed interactive controls (${beforeInteractive} → ${afterInteractive}), which is a regression even if the finding score dropped.`;
  }
  if (!keptPrimary && beforeVisible >= 6 && afterVisible <= Math.max(2, Math.floor(beforeVisible * 0.55))) {
    return `After hid or deleted visible content (${beforeVisible} → ${afterVisible} nodes), which is a regression even if the finding score dropped.`;
  }
  const beforeMin = minInteractiveArea(before);
  const afterMin = minInteractiveArea(after);
  if (beforeMin >= 24 * 24 && afterMin > 0 && afterMin < beforeMin * 0.7 && afterMin < 24 * 24) {
    return `After shrank hit areas (${Math.round(beforeMin)}px² → ${Math.round(afterMin)}px²), which is a regression even if the finding score dropped.`;
  }
  const beforeNav = before.marks.filter((mark) => /nav|menu|back|home|billing|help/i.test(`${mark.name} ${mark.selector}`)).length;
  const afterNav = after.marks.filter((mark) => /nav|menu|back|home|billing|help/i.test(`${mark.name} ${mark.selector}`)).length;
  if (beforeNav >= 2 && afterNav === 0) {
    return "After dropped navigation or return-path controls, which is a regression even if the finding score dropped.";
  }
  const beforeText = before.marks.reduce((sum, mark) => sum + mark.name.length, 0);
  const afterText = after.marks.reduce((sum, mark) => sum + mark.name.length, 0);
  if (beforeText >= 40 && afterText < beforeText * 0.72 && afterInteractive >= Math.max(1, Math.floor(beforeInteractive * 0.7))) {
    return `After deleted visible copy (${beforeText} → ${afterText} characters), which is a regression even if the finding score dropped.`;
  }
  return null;
}

function minInteractiveArea(result: CompareResult["before"]): number {
  const areas = result.marks.filter((mark) => mark.interactive).map((mark) => mark.bbox.width * mark.bbox.height);
  return areas.length === 0 ? 0 : Math.min(...areas);
}

function keepsPrimaryTask(before: CompareResult["before"], after: CompareResult["after"]): boolean {
  const beforeNames = new Set(
    before.marks
      .filter((mark) => mark.interactive || mark.attention_tier === "high")
      .map((mark) => mark.name.trim().toLowerCase())
      .filter((name) => name.length >= 4),
  );
  if (beforeNames.size === 0) return after.marks.length > 0;
  return after.marks.some((mark) => beforeNames.has(mark.name.trim().toLowerCase()) && (mark.interactive || mark.attention_tier === "high"));
}
