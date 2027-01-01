import { access, readFile } from "node:fs/promises";
import path from "node:path";
import { contrastRatio, hueDistance, parseCssColor, rgbToOklch } from "../color/parse.js";
import type {
  AudienceKind,
  DensityTier,
  ExtractedNode,
  PageMetrics,
  PageSnapshot,
  ProductLockKey,
  ProductProfile,
  RadiusFamily,
} from "../types.js";
import { round4 } from "./math.js";
import type { ProductProfileInvariant } from "./types.js";

const LOCK_KEYS: ProductLockKey[] = ["audience", "density", "radiusFamily", "brandHue", "primaryCtaGoal"];

export async function loadProductProfile(cwd: string, configPath?: string | null): Promise<ProductProfile | null> {
  const candidates = [
    path.resolve(cwd, "eyeline.config.json"),
    ...(configPath ? [path.resolve(cwd, configPath)] : []),
    path.resolve(cwd, "eyeline.config.yaml"),
    path.resolve(cwd, "eyeline.config.yml"),
  ];
  for (const candidate of candidates) {
    const parsed = await readJsonOrYaml(candidate);
    const profile = profileFromUnknown(parsed);
    if (profile) return profile;
  }
  return null;
}

export function inferProductProfile(snapshot: PageSnapshot, metrics: PageMetrics): ProductProfile {
  const measured = measureScreen(snapshot, metrics);
  return {
    audience: measured.audience,
    density: measured.density,
    radiusFamily: measured.radiusFamily,
    brandHue: measured.brandHue,
    primaryCtaGoal: measured.primaryCtaGoal,
    locked: [],
    inferred: true,
  };
}

export function evaluateProductProfile(input: {
  snapshot: PageSnapshot;
  metrics: PageMetrics;
  profile: ProductProfile;
}): ProductProfileInvariant {
  const measured = measureScreen(input.snapshot, input.metrics);
  const locked = new Set(input.profile.locked);
  const drifts: ProductProfileInvariant["drifts"] = [];
  const conflicts: ProductProfileInvariant["conflicts"] = [];

  if (locked.has("radiusFamily") && input.profile.radiusFamily !== measured.radiusFamily) {
    const lockedSharp = input.profile.radiusFamily === "sharp" && measured.medianRadius >= 16;
    const familyMismatch = familyDistance(input.profile.radiusFamily, measured.radiusFamily) >= 1;
    if (lockedSharp || familyMismatch) {
      drifts.push({
        key: "radiusFamily",
        evidence: `Locked radiusFamily ${input.profile.radiusFamily} drifted to ${measured.radiusFamily} (median radius ${measured.medianRadius}px).`,
        selector: measured.radiusSelector,
      });
    }
  }

  if (locked.has("density") && input.profile.density !== measured.density) {
    drifts.push({
      key: "density",
      evidence: `Locked density ${input.profile.density} drifted to ${measured.density} (density ${measured.densityValue}, whitespace ${input.metrics.whitespaceRatio}).`,
      selector: "body",
    });
  }

  if (locked.has("audience") && input.profile.audience !== measured.audience) {
    drifts.push({
      key: "audience",
      evidence: `Locked audience ${input.profile.audience} drifted to ${measured.audience} (median type ${measured.medianType}px, density ${measured.densityValue}).`,
      selector: "body",
    });
  }

  if (locked.has("brandHue") && hueDistance(input.profile.brandHue, measured.brandHue) > 28 && measured.brandChroma >= 0.06) {
    drifts.push({
      key: "brandHue",
      evidence: `Locked brandHue ${input.profile.brandHue} drifted to ${round4(measured.brandHue)} (Δh ${round4(hueDistance(input.profile.brandHue, measured.brandHue))}°).`,
      selector: measured.primarySelector,
    });
  }

  if (locked.has("primaryCtaGoal") && input.profile.primaryCtaGoal) {
    const lockedGoal = input.profile.primaryCtaGoal.trim().toLowerCase();
    const measuredGoal = measured.primaryCtaGoal.trim().toLowerCase();
    const stolen = measured.topSalienceName && measured.topSalienceName.trim().toLowerCase() !== lockedGoal && measured.dominance < 1.15;
    if ((measuredGoal && measuredGoal !== lockedGoal) || stolen) {
      drifts.push({
        key: "primaryCtaGoal",
        evidence: `Locked primaryCtaGoal "${input.profile.primaryCtaGoal}" lost salience to "${measured.topSalienceName || measured.primaryCtaGoal}" (dominance ${measured.dominance}).`,
        selector: measured.primarySelector,
      });
    }
  }

  if (locked.has("brandHue")) {
    const fill = hueToFill(input.profile.brandHue, Math.max(0.14, measured.brandChroma));
    const white = { r: 255, g: 255, b: 255, a: 1 };
    const whiteContrast = contrastRatio(white, fill);
    if (whiteContrast < 4.5) {
      conflicts.push({
        key: "brandHue",
        evidence: `Locked brandHue ${input.profile.brandHue} yields white-text contrast ${round4(whiteContrast)}:1, below 4.5:1.`,
      });
    }
    if (isGreenish(input.profile.brandHue) && measured.successHue !== null && hueDistance(input.profile.brandHue, measured.successHue) <= 24) {
      conflicts.push({
        key: "brandHue",
        evidence: `Locked vivid-green brandHue ${input.profile.brandHue} collides with success green near ${round4(measured.successHue)}°.`,
      });
    }
  }

  return {
    profile: input.profile,
    measuredAudience: measured.audience,
    measuredDensity: measured.density,
    measuredRadiusFamily: measured.radiusFamily,
    measuredBrandHue: round4(measured.brandHue),
    measuredPrimaryCtaGoal: measured.primaryCtaGoal,
    medianRadius: measured.medianRadius,
    densityValue: measured.densityValue,
    unlocked: LOCK_KEYS.filter((key) => !locked.has(key)),
    drifts,
    conflicts,
  };
}

export function lockSnippet(key: ProductLockKey, profile: ProductProfile): string {
  const value =
    key === "brandHue"
      ? String(profile.brandHue)
      : key === "primaryCtaGoal"
        ? JSON.stringify(profile.primaryCtaGoal)
        : JSON.stringify(profile[key]);
  return `{"${key}": ${value}, "locked": ["${key}"]}`;
}

function measureScreen(snapshot: PageSnapshot, metrics: PageMetrics) {
  const visible = snapshot.nodes.filter((node) => !node.visuallyHidden && !node.occluded);
  const radii = visible
    .filter((node) => (node.tag === "article" || node.tag === "button" || /card|panel/.test(node.selector)) && node.borderRadius > 0)
    .map((node) => node.borderRadius);
  const medianRadius = median(radii);
  const radiusFamily = familyOf(medianRadius);
  const radiusSelector = visible.find((node) => node.borderRadius >= medianRadius && medianRadius > 0)?.selector ?? null;
  const densityValue = metrics.density;
  const density: DensityTier = densityValue >= 0.42 || metrics.whitespaceRatio < 0.28 ? "compact" : densityValue <= 0.18 && metrics.whitespaceRatio >= 0.45 ? "spacious" : "comfortable";
  const types = visible.filter((node) => node.hasDirectText).map((node) => node.fontSize);
  const medianType = median(types) || 16;
  const audience: AudienceKind = density === "compact" && medianType <= 14 ? "expert" : medianType >= 16 && density !== "compact" ? "novice" : "mixed";
  const primary = pickPrimary(visible);
  const fill = primary ? parseCssColor(primary.backgroundColor) ?? parseCssColor(primary.color) : null;
  const oklch = fill ? rgbToOklch(fill.r, fill.g, fill.b) : { l: 0, c: 0, h: 250 };
  const success = visible.find((node) => /\b(success|saved|complete)\b/i.test(`${node.name} ${node.text} ${node.selector}`));
  const successFill = success ? parseCssColor(success.backgroundColor) ?? parseCssColor(success.color) : null;
  const ranked = [...visible.filter((node) => node.interactive && !node.inlineLink)].sort((a, b) => attention(b) - attention(a));
  const top = ranked[0];
  const second = ranked[1];
  const dominance = top && second ? attention(top) / Math.max(attention(second), 0.0001) : 2;
  return {
    audience,
    density,
    radiusFamily,
    brandHue: oklch.h,
    brandChroma: oklch.c,
    primaryCtaGoal: (primary?.name || primary?.text || "").trim(),
    medianRadius: round4(medianRadius),
    medianType: round4(medianType),
    densityValue: round4(densityValue),
    radiusSelector,
    primarySelector: primary?.selector ?? null,
    successHue: successFill ? rgbToOklch(successFill.r, successFill.g, successFill.b).h : null,
    topSalienceName: (top?.name || top?.text || "").trim(),
    dominance: round4(dominance),
  };
}

function pickPrimary(visible: ExtractedNode[]): ExtractedNode | null {
  return (
    visible.find((node) => node.primaryControl && node.interactive) ??
    visible.find((node) => node.interactive && node.chroma >= 0.28) ??
    visible.find((node) => node.interactive && !node.inlineLink) ??
    null
  );
}

function attention(node: ExtractedNode): number {
  return node.bbox.width * node.bbox.height * (0.4 + node.chroma) * (node.primaryControl ? 1.4 : 1);
}

function familyOf(radius: number): RadiusFamily {
  if (radius <= 6) return "sharp";
  if (radius <= 12) return "soft";
  if (radius <= 20) return "round";
  return "pill";
}

function familyDistance(a: RadiusFamily, b: RadiusFamily): number {
  const order: RadiusFamily[] = ["sharp", "soft", "round", "pill"];
  return Math.abs(order.indexOf(a) - order.indexOf(b));
}

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)] ?? 0;
}

function isGreenish(hue: number): boolean {
  return hue >= 120 && hue <= 170;
}

function hueToFill(hue: number, chroma: number) {
  const h = ((hue % 360) + 360) % 360;
  const c = Math.min(0.37, Math.max(0.04, chroma));
  const l = 0.62;
  const a = Math.cos((h * Math.PI) / 180) * c;
  const b = Math.sin((h * Math.PI) / 180) * c;
  const l_ = l + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = l - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = l - 0.0894841775 * a - 1.291485548 * b;
  const L = l_ ** 3;
  const M = m_ ** 3;
  const S = s_ ** 3;
  const r = 4.0767416621 * L - 3.3077115913 * M + 0.2309699292 * S;
  const g = -1.2684380046 * L + 2.6097574011 * M - 0.3413193965 * S;
  const bl = -0.0041960863 * L - 0.7034186147 * M + 1.707614701 * S;
  const encode = (value: number) => {
    const clipped = Math.min(1, Math.max(0, value));
    const srgb = clipped <= 0.0031308 ? 12.92 * clipped : 1.055 * clipped ** (1 / 2.4) - 0.055;
    return Math.round(srgb * 255);
  };
  return { r: encode(r), g: encode(g), b: encode(bl), a: 1 };
}

async function readJsonOrYaml(filePath: string): Promise<unknown> {
  try {
    await access(filePath);
  } catch {
    return null;
  }
  const raw = await readFile(filePath, "utf8");
  if (filePath.endsWith(".json")) return JSON.parse(raw);
  try {
    const { parse } = await import("yaml");
    return parse(raw);
  } catch {
    return null;
  }
}

function profileFromUnknown(raw: unknown): ProductProfile | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  const nested = obj.product && typeof obj.product === "object" ? (obj.product as Record<string, unknown>) : obj;
  const keys = ["audience", "density", "radiusFamily", "brandHue", "primaryCtaGoal", "locked"];
  if (!keys.some((key) => key in nested)) return null;
  const locked = Array.isArray(nested.locked)
    ? nested.locked.filter((key): key is ProductLockKey => LOCK_KEYS.includes(key as ProductLockKey))
    : [];
  return {
    audience: asAudience(nested.audience),
    density: asDensity(nested.density),
    radiusFamily: asRadius(nested.radiusFamily),
    brandHue: typeof nested.brandHue === "number" ? nested.brandHue : 250,
    primaryCtaGoal: typeof nested.primaryCtaGoal === "string" ? nested.primaryCtaGoal : "",
    locked,
    inferred: false,
  };
}

function asAudience(value: unknown): AudienceKind {
  return value === "novice" || value === "expert" || value === "mixed" ? value : "mixed";
}

function asDensity(value: unknown): DensityTier {
  return value === "compact" || value === "comfortable" || value === "spacious" ? value : "comfortable";
}

function asRadius(value: unknown): RadiusFamily {
  return value === "sharp" || value === "soft" || value === "round" || value === "pill" ? value : "soft";
}
