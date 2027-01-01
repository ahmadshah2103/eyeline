import { z } from "zod";
import { DEFAULT_PRINCIPLES } from "./principles.js";
import { isPresetName, presetConfig } from "./presets.js";
import type { UxConfig } from "../types.js";

const severitySchema = z.enum(["critical", "major", "minor"]);

export const uxConfigSchema = z.object({
  version: z.literal(1).default(1),
  preset: z.enum(["linear-minimal", "adobe-spectrum", "saas-dashboard"]).default("linear-minimal"),
  personas: z
    .array(
      z.object({
        id: z.string().min(1),
        role: z.string().min(1),
        expertise: z.enum(["novice", "intermediate", "expert"]),
        state: z.string().min(1),
        primary_goal: z.string().min(1),
      }),
    )
    .default([]),
  workflows: z
    .array(
      z.object({
        id: z.string().min(1),
        route: z.string().optional(),
        primary_cta: z.string().min(1),
        max_competing_high_attention: z.number().int().positive().default(1),
        persona_id: z.string().optional(),
      }),
    )
    .default([]),
  budgets: z
    .object({
      max_distinct_saturated_hues: z.number().int().positive().optional(),
      max_header_actions: z.number().int().positive().optional(),
      min_contrast: z.number().positive().optional(),
      min_contrast_aaa: z.number().positive().optional(),
      max_density: z.number().positive().optional(),
      min_touch_target: z.number().positive().optional(),
      max_high_attention_elements: z.number().int().positive().optional(),
      min_font_size: z.number().positive().optional(),
      max_color_entropy: z.number().positive().optional(),
      density_tier: z.enum(["compact", "comfortable", "spacious"]).optional(),
    })
    .default({}),
  principles: z
    .array(
      z.object({
        id: z.string().min(1),
        title: z.string().min(1),
        description: z.string().min(1),
        severity_default: severitySchema,
      }),
    )
    .optional(),
  examples: z
    .array(
      z.object({
        id: z.string().min(1),
        label: z.enum(["good", "bad"]),
        path: z.string().min(1),
        notes: z.string().optional(),
      }),
    )
    .default([]),
  viewports: z
    .array(
      z.object({
        name: z.string().min(1),
        width: z.number().int().positive(),
        height: z.number().int().positive(),
      }),
    )
    .optional(),
});

export function normalizeConfig(raw: unknown): UxConfig {
  const parsed = uxConfigSchema.parse(raw ?? {});
  const preset = isPresetName(parsed.preset) ? parsed.preset : "linear-minimal";
  const base = presetConfig(preset);
  const principles = parsed.principles?.length
    ? mergePrinciples(parsed.principles)
    : base.principles;

  const budgets = {
    ...base.budgets,
    ...Object.fromEntries(Object.entries(parsed.budgets).filter(([, value]) => value !== undefined)),
  } as UxConfig["budgets"];

  const config: UxConfig = {
    version: 1,
    preset,
    personas: parsed.personas.length ? parsed.personas : base.personas,
    workflows: parsed.workflows.length
      ? parsed.workflows.map((workflow) => ({
          id: workflow.id,
          primary_cta: workflow.primary_cta,
          max_competing_high_attention: workflow.max_competing_high_attention,
          ...(workflow.route ? { route: workflow.route } : {}),
          ...(workflow.persona_id ? { persona_id: workflow.persona_id } : {}),
        }))
      : base.workflows,
    budgets,
    principles,
    examples: parsed.examples.map((example) => ({
      id: example.id,
      label: example.label,
      path: example.path,
      ...(example.notes ? { notes: example.notes } : {}),
    })),
    viewports: parsed.viewports?.length ? parsed.viewports : base.viewports,
  };
  return config;
}

function mergePrinciples(
  custom: Array<{
    id: string;
    title: string;
    description: string;
    severity_default: "critical" | "major" | "minor";
  }>,
): UxConfig["principles"] {
  const byId = new Map(DEFAULT_PRINCIPLES.map((principle) => [principle.id, { ...principle }]));
  for (const principle of custom) {
    byId.set(principle.id, principle);
  }
  return [...byId.values()];
}
