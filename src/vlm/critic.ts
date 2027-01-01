import { readFile } from "node:fs/promises";
import sharp from "sharp";
import type { ContextBrief, Finding, Mark, Persona, UxConfig, Workflow } from "../types.js";
import { resolveVlmClient, type VlmClient } from "./client.js";
import { filterVlmFindings, parseJsonPayload, type RawVlmFinding } from "./filter.js";

export async function runVlmCritic(input: {
  somPath: string;
  marks: Mark[];
  context: ContextBrief;
  config: UxConfig;
  persona: Persona | null;
  workflow: Workflow | null;
  viewport: string;
  client?: VlmClient | null;
}): Promise<{ findings: Finding[]; dropped: number; used: boolean }> {
  const client = input.client === undefined ? resolveVlmClient() : input.client;
  if (!client) return { findings: [], dropped: 0, used: false };

  const image = await readFile(input.somPath);
  const markTable = input.marks.slice(0, 40).map((mark) => ({
    mark_id: mark.mark_id,
    selector: mark.selector,
    name: mark.name,
    attention_tier: mark.attention_tier,
  }));

  const observePrompt = [
    "You are extracting visual facts from a UI screenshot with Set-of-Mark labels.",
    "Cite only existing [#id] marks. Do not invent coordinates or Likert scores.",
    "Return JSON: {\"observations\":[{\"mark_id\":1,\"fact\":\"...\"}]}",
    `Context: ${JSON.stringify({
      user_goal: input.context.user_goal,
      screen_intent: input.context.screen_intent,
      persona: input.context.persona,
      workflow: input.context.workflow,
    })}`,
    `Marks: ${JSON.stringify(markTable)}`,
  ].join("\n");

  const observationsText = await client.complete({ prompt: observePrompt, imagePng: image });
  const observations = parseJsonPayload(observationsText);

  const judgePrompt = [
    "Judge the UI using the observations and the team constitution.",
    "Every finding MUST cite an existing mark_id and a principle_id from the list.",
    "Use severity critical|major|minor. Never emit 1-10 scores.",
    "Include user_impact for the persona and 1-3 resolution_options with tradeoffs.",
    "Return JSON: {\"findings\":[{\"mark_id\":1,\"principle_id\":\"attention.single-high\",\"severity\":\"major\",\"evidence\":\"...\",\"user_impact\":\"...\",\"concrete_fix\":\"...\"}]}",
    `Principles: ${JSON.stringify(input.config.principles.map((principle) => principle.id))}`,
    `Budgets: ${JSON.stringify(input.config.budgets)}`,
    `Observations: ${JSON.stringify(observations)}`,
    `Marks: ${JSON.stringify(markTable)}`,
  ].join("\n");

  const judgedText = await client.complete({ prompt: judgePrompt, imagePng: image });
  const judged = parseJsonPayload(judgedText) as { findings?: RawVlmFinding[] };
  const filtered = filterVlmFindings({
    raw: Array.isArray(judged.findings) ? judged.findings : [],
    marks: input.marks,
    config: input.config,
    persona: input.persona,
    workflow: input.workflow,
    viewport: input.viewport,
  });
  return { ...filtered, used: true };
}

export async function runVlmPairwise(input: {
  beforePng: Buffer;
  afterPng: Buffer;
  client?: VlmClient | null;
}): Promise<{ winner: "before" | "after" | "tie" | "undetermined"; rationale: string } | null> {
  const client = input.client === undefined ? resolveVlmClient() : input.client;
  if (!client) return null;
  const prompt = [
    "Compare two UI screenshots pairwise. Do not emit Likert scores.",
    "Return JSON: {\"winner\":\"before\"|\"after\"|\"tie\",\"rationale\":\"...\"}",
    "Prefer the screen that better supports a single primary action and readable hierarchy.",
  ].join("\n");
  const composite = await sideBySide(input.beforePng, input.afterPng);
  const text = await client.complete({
    prompt: `${prompt}\nThe image is BEFORE on the left and AFTER on the right.`,
    imagePng: composite,
  });
  try {
    const parsed = parseJsonPayload(text) as { winner?: string; rationale?: string };
    const winner =
      parsed.winner === "before" || parsed.winner === "after" || parsed.winner === "tie" ? parsed.winner : "undetermined";
    return { winner, rationale: parsed.rationale ?? "Pairwise VLM comparison completed." };
  } catch {
    return { winner: "undetermined", rationale: "VLM pairwise response was not parseable." };
  }
}

async function sideBySide(before: Buffer, after: Buffer): Promise<Buffer> {
  const left = await sharp(before).resize({ width: 640, height: 400, fit: "inside" }).png().toBuffer();
  const right = await sharp(after).resize({ width: 640, height: 400, fit: "inside" }).png().toBuffer();
  const leftMeta = await sharp(left).metadata();
  const rightMeta = await sharp(right).metadata();
  const height = Math.max(leftMeta.height ?? 400, rightMeta.height ?? 400);
  const width = (leftMeta.width ?? 640) + (rightMeta.width ?? 640);
  return sharp({
    create: { width, height, channels: 3, background: "#111827" },
  })
    .composite([
      { input: left, top: 0, left: 0 },
      { input: right, top: 0, left: leftMeta.width ?? 640 },
    ])
    .png()
    .toBuffer();
}
