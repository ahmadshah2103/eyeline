import { access, readFile } from "node:fs/promises";
import path from "node:path";
import { parse as parseYaml } from "yaml";
import { normalizeConfig } from "./schema.js";
import { presetConfig } from "./presets.js";
import type { UxConfig } from "../types.js";

export interface LoadedConfig {
  config: UxConfig;
  configPath: string | null;
}

export async function loadConfig(options: {
  cwd?: string;
  configPath?: string;
}): Promise<LoadedConfig> {
  const cwd = options.cwd ?? process.cwd();
  const candidates = options.configPath
    ? [path.resolve(cwd, options.configPath)]
    : [
        path.resolve(cwd, "eyeline.config.yaml"),
        path.resolve(cwd, "eyeline.config.yml"),
        path.resolve(cwd, "eyeline.config.json"),
        path.resolve(cwd, "ux.config.yaml"),
        path.resolve(cwd, "ux.config.yml"),
        path.resolve(cwd, "ux.config.json"),
      ];

  for (const candidate of candidates) {
    if (await exists(candidate)) {
      const raw = await readFile(candidate, "utf8");
      const parsed = candidate.endsWith(".json") ? JSON.parse(raw) : parseYaml(raw);
      if (candidate.endsWith(".json") && looksLikeProductVector(parsed)) continue;
      return { config: normalizeConfig(parsed), configPath: candidate };
    }
  }

  if (options.configPath) {
    throw new Error(`UX config not found: ${path.resolve(cwd, options.configPath)}`);
  }

  return { config: presetConfig("linear-minimal"), configPath: null };
}

async function exists(filePath: string): Promise<boolean> {
  try {
    await access(filePath);
    return true;
  } catch {
    return false;
  }
}

function looksLikeProductVector(parsed: unknown): boolean {
  if (!parsed || typeof parsed !== "object") return false;
  const obj = parsed as Record<string, unknown>;
  const productKeys = ["audience", "density", "radiusFamily", "brandHue", "primaryCtaGoal", "locked", "product"];
  const hasProduct = productKeys.some((key) => key in obj);
  const hasUx = "preset" in obj || "personas" in obj || "workflows" in obj || "budgets" in obj;
  return hasProduct && !hasUx;
}
