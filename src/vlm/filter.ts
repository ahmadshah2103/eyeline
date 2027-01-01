import { attachGuidance } from "../guidance/options.js";
import type { Finding, Mark, Persona, Severity, UxConfig, Workflow } from "../types.js";

export interface RawVlmFinding {
  mark_id?: unknown;
  principle_id?: unknown;
  severity?: unknown;
  evidence?: unknown;
  user_impact?: unknown;
  concrete_fix?: unknown;
  resolution_options?: unknown;
}

export function filterVlmFindings(input: {
  raw: RawVlmFinding[];
  marks: Mark[];
  config: UxConfig;
  persona: Persona | null;
  workflow: Workflow | null;
  viewport: string;
}): { findings: Finding[]; dropped: number } {
  const markIds = new Set(input.marks.map((mark) => mark.mark_id));
  const principles = new Set(input.config.principles.map((principle) => principle.id));
  const findings: Finding[] = [];
  let dropped = 0;
  let seq = 1;

  for (const raw of input.raw) {
    const markId = typeof raw.mark_id === "number" ? raw.mark_id : Number(raw.mark_id);
    const principleId = typeof raw.principle_id === "string" ? raw.principle_id : "";
    if (!Number.isInteger(markId) || !markIds.has(markId) || !principles.has(principleId)) {
      dropped += 1;
      continue;
    }
    const mark = input.marks.find((candidate) => candidate.mark_id === markId)!;
    const severity = normalizeSeverity(raw.severity);
    findings.push(
      attachGuidance(
        {
          id: `v${seq++}`,
          mark_id: markId,
          selector: mark.selector,
          bbox: mark.bbox,
          principle_id: principleId,
          severity,
          evidence: typeof raw.evidence === "string" ? raw.evidence : `VLM cited [#${markId}] against ${principleId}.`,
          source: "vlm",
          viewport: input.viewport,
          ...(typeof raw.user_impact === "string" ? { user_impact: raw.user_impact } : {}),
          ...(typeof raw.concrete_fix === "string" ? { concrete_fix: raw.concrete_fix } : {}),
        },
        input.config,
        input.persona,
        input.workflow,
      ),
    );
  }

  return { findings, dropped };
}

function normalizeSeverity(value: unknown): Severity {
  if (value === "critical" || value === "major" || value === "minor") return value;
  if (value === "warning") return "major";
  if (value === "info") return "minor";
  return "minor";
}

export function parseJsonPayload(text: string): unknown {
  const trimmed = text.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/);
  const body = fenced?.[1] ?? trimmed;
  const start = body.indexOf("{") >= 0 && (body.indexOf("[") < 0 || body.indexOf("{") < body.indexOf("["))
    ? body.indexOf("{")
    : body.indexOf("[");
  const slice = start >= 0 ? body.slice(start) : body;
  return JSON.parse(slice);
}
