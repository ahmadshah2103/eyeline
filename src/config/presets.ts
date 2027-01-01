import { DEFAULT_PRINCIPLES } from "./principles.js";
import type { Budgets, PresetName, UxConfig } from "../types.js";

const VIEWPORTS = [
  { name: "desktop", width: 1440, height: 900 },
  { name: "mobile", width: 390, height: 844 },
];

export const PRESET_BUDGETS: Record<PresetName, Budgets> = {
  "linear-minimal": {
    max_distinct_saturated_hues: 2,
    max_header_actions: 6,
    min_contrast: 4.5,
    max_density: 0.82,
    min_touch_target: 24,
    max_high_attention_elements: 1,
    min_font_size: 12,
    max_color_entropy: 4.6,
    density_tier: "compact",
  },
  "adobe-spectrum": {
    max_distinct_saturated_hues: 2,
    max_header_actions: 6,
    min_contrast: 4.5,
    min_contrast_aaa: 7,
    max_density: 0.74,
    min_touch_target: 24,
    max_high_attention_elements: 1,
    min_font_size: 12,
    max_color_entropy: 4.4,
    density_tier: "comfortable",
  },
  "saas-dashboard": {
    max_distinct_saturated_hues: 3,
    max_header_actions: 8,
    min_contrast: 4.5,
    max_density: 0.86,
    min_touch_target: 24,
    max_high_attention_elements: 2,
    min_font_size: 12,
    max_color_entropy: 5.0,
    density_tier: "compact",
  },
};

export function presetConfig(preset: PresetName = "linear-minimal"): UxConfig {
  return {
    version: 1,
    preset,
    personas: [
      {
        id: "operator",
        role: "Product engineer shipping UI with a coding agent",
        expertise: "intermediate",
        state: "daily_triage",
        primary_goal: "Complete the primary workflow on this screen without hunting through chrome.",
      },
    ],
    workflows: [
      {
        id: "primary",
        primary_cta: "Continue",
        max_competing_high_attention: PRESET_BUDGETS[preset].max_high_attention_elements,
        persona_id: "operator",
      },
    ],
    budgets: { ...PRESET_BUDGETS[preset] },
    principles: DEFAULT_PRINCIPLES.map((principle) => ({ ...principle })),
    examples: [],
    viewports: VIEWPORTS.map((viewport) => ({ ...viewport })),
  };
}

export function isPresetName(value: string): value is PresetName {
  return value === "linear-minimal" || value === "adobe-spectrum" || value === "saas-dashboard";
}
