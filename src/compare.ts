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

  let pairwise: CompareResult["pairwise"] = {
    winner,
    rationale: `Deterministic severity score moved from ${beforeScore} to ${afterScore}. Resolved ${resolved.length}, introduced ${introduced.length}.`,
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
