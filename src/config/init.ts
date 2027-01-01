import { access, writeFile } from "node:fs/promises";
import path from "node:path";
import { isPresetName } from "./presets.js";
import type { PresetName } from "../types.js";

export interface InitOptions {
  cwd?: string;
  preset?: string;
  force?: boolean;
  primaryCta?: string;
}

export async function initConfig(options: InitOptions = {}): Promise<{ path: string; created: boolean }> {
  const cwd = options.cwd ?? process.cwd();
  const preset: PresetName = options.preset && isPresetName(options.preset) ? options.preset : "linear-minimal";
  const target = path.resolve(cwd, "eyeline.config.yaml");
  if (!options.force && (await exists(target))) {
    return { path: target, created: false };
  }

  const primaryCta = options.primaryCta ?? "Continue";
  const yaml = renderConfigYaml(preset, primaryCta);
  await writeFile(target, yaml, "utf8");
  return { path: target, created: true };
}

export function renderConfigYaml(preset: PresetName, primaryCta: string): string {
  return `# eyeline team constitution
# Checked into git as the single source of truth for UX judgment.
# Deterministic checks catch objective signals; final design judgment stays
# collaborative between the coding agent and this file.

version: 1
preset: ${preset}

personas:
  - id: operator
    role: Product engineer shipping UI with a coding agent
    expertise: intermediate
    state: daily_triage
    primary_goal: Complete the primary workflow on this screen without hunting through chrome.

workflows:
  - id: primary
    route: /
    primary_cta: ${JSON.stringify(primaryCta)}
    max_competing_high_attention: 1
    persona_id: operator

budgets:
  max_distinct_saturated_hues: ${preset === "saas-dashboard" ? 3 : 2}
  max_header_actions: ${preset === "saas-dashboard" ? 8 : 6}
  min_contrast: 4.5
  max_density: ${preset === "adobe-spectrum" ? 0.74 : preset === "saas-dashboard" ? 0.86 : 0.82}
  min_touch_target: 24
  max_high_attention_elements: ${preset === "saas-dashboard" ? 2 : 1}
  min_font_size: 12
  max_color_entropy: ${preset === "adobe-spectrum" ? 4.4 : preset === "saas-dashboard" ? 5.0 : 4.6}
  density_tier: ${preset === "adobe-spectrum" ? "comfortable" : "compact"}

principles:
  - id: attention.single-high
    title: Single high-attention group
    description: Only one element or group of elements should have high attention on a page.
    severity_default: major
  - id: color.saturated-hue-budget
    title: Saturated hue budget
    description: Stay within the team budget for distinct saturated hues.
    severity_default: major

examples: []

viewports:
  - name: desktop
    width: 1440
    height: 900
  - name: mobile
    width: 390
    height: 844
`;
}

async function exists(filePath: string): Promise<boolean> {
  try {
    await access(filePath);
    return true;
  } catch {
    return false;
  }
}
