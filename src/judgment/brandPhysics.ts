import { contrastRatio, hueDistance, parseCssColor, relativeLuminance, rgbToOklch } from "../color/parse.js";
import type { ExtractedNode, PageSnapshot, Rgba } from "../types.js";
import { containsBox } from "../analysis/geometry.js";
import { round4 } from "./math.js";
import type { BrandPhysicsInvariant } from "./types.js";

const SUCCESS_RE = /\b(success|saved|complete|passed|ok|healthy)\b/i;
const DANGER_RE = /\b(danger|error|failed|destructive|invalid)\b/i;
const WARNING_RE = /\b(warning|caution|pending|degraded)\b/i;

export function computeBrandPhysics(snapshot: PageSnapshot): BrandPhysicsInvariant {
  const visible = snapshot.nodes.filter((node) => !node.visuallyHidden && !node.occluded && !node.decorative);
  const bg = pageBackground(snapshot, visible);
  const bgL = bg ? rgbToOklch(bg.r, bg.g, bg.b).l : 1;
  const primary = pickPrimary(visible);
  const semantic = collectSemantic(visible);
  const channel = measureChannelSeparation(primary, semantic);
  const pop = measurePopOut(visible, primary);
  const elevation = measureElevation(visible, bgL);
  const halation = measureHalation(visible, bg, bgL);

  return {
    backgroundL: round4(bgL),
    darkTheme: bgL < 0.25,
    primarySelector: primary?.selector ?? null,
    primaryHue: channel.primaryHue,
    simulatedPrimaryHue: channel.simulatedPrimaryHue,
    successHue: channel.successHue,
    dangerHue: channel.dangerHue,
    warningHue: channel.warningHue,
    channelCollision: channel.collision,
    whiteTextContrast: channel.whiteTextContrast,
    whiteTextFails: channel.whiteTextFails,
    dualPolarityFails: channel.dualPolarityFails,
    popOutRatio: pop.ratio,
    primaryChroma: pop.primaryChroma,
    secondaryChroma: pop.secondaryChroma,
    popOutFails: pop.fails,
    elevationSamples: elevation.samples,
    elevationViolations: elevation.violations,
    elevationSelector: elevation.selector,
    halation: halation.flag,
    halationContrast: halation.contrast,
    halationWords: halation.words,
  };
}

export function relativeY(color: Rgba): number {
  return 0.2126 * (color.r / 255) + 0.7152 * (color.g / 255) + 0.0722 * (color.b / 255);
}

export function simulateCvd(color: Rgba, kind: "deuteranopia" | "protanopia"): Rgba {
  const lin = (channel: number) => {
    const s = channel / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  const R = lin(color.r);
  const G = lin(color.g);
  const B = lin(color.b);
  const L = 17.8824 * R + 43.5161 * G + 4.11935 * B;
  const M = 3.45565 * R + 27.1554 * G + 3.86714 * B;
  const S = 0.0299566 * R + 0.184309 * G + 1.46709 * B;
  const Lp = kind === "protanopia" ? 2.02344 * M - 2.52581 * S : L;
  const Mp = kind === "protanopia" ? M : 0.494207 * L + 1.24827 * S;
  const Sp = S;
  let r = 0.0809444479 * Lp - 0.130504409 * Mp + 0.116721066 * Sp;
  let g = -0.0102485335 * Lp + 0.0540193266 * Mp - 0.113614708 * Sp;
  let b = -0.000365296938 * Lp - 0.00412161469 * Mp + 0.693511405 * Sp;
  const encode = (value: number) => {
    const clipped = Math.min(1, Math.max(0, value));
    const srgb = clipped <= 0.0031308 ? 12.92 * clipped : 1.055 * clipped ** (1 / 2.4) - 0.055;
    return Math.round(srgb * 255);
  };
  r = encode(r);
  g = encode(g);
  b = encode(b);
  return { r, g, b, a: color.a };
}

function measureChannelSeparation(
  primary: ExtractedNode | null,
  semantic: { success: Rgba | null; danger: Rgba | null; warning: Rgba | null },
): {
  primaryHue: number | null;
  simulatedPrimaryHue: number | null;
  successHue: number | null;
  dangerHue: number | null;
  warningHue: number | null;
  collision: boolean;
  whiteTextContrast: number | null;
  whiteTextFails: boolean;
  dualPolarityFails: boolean;
} {
  const empty = {
    primaryHue: null,
    simulatedPrimaryHue: null,
    successHue: semantic.success ? rgbToOklch(semantic.success.r, semantic.success.g, semantic.success.b).h : null,
    dangerHue: semantic.danger ? rgbToOklch(semantic.danger.r, semantic.danger.g, semantic.danger.b).h : null,
    warningHue: semantic.warning ? rgbToOklch(semantic.warning.r, semantic.warning.g, semantic.warning.b).h : null,
    collision: false,
    whiteTextContrast: null,
    whiteTextFails: false,
    dualPolarityFails: false,
  };
  if (!primary) return empty;
  const fill = sampleFill(primary);
  if (!fill) return empty;
  const primaryOklch = rgbToOklch(fill.r, fill.g, fill.b);
  const deut = simulateCvd(fill, "deuteranopia");
  const prot = simulateCvd(fill, "protanopia");
  const simulated = rgbToOklch(deut.r, deut.g, deut.b);
  let collision = false;
  const collideWith = (status: Rgba | null, kind: "success" | "danger") => {
    if (!status) return;
    const statusSim = simulateCvd(status, "deuteranopia");
    const statusProt = simulateCvd(status, "protanopia");
    const a = rgbToOklch(statusSim.r, statusSim.g, statusSim.b);
    const b = rgbToOklch(statusProt.r, statusProt.g, statusProt.b);
    const pProt = rgbToOklch(prot.r, prot.g, prot.b);
    const close =
      (hueDistance(simulated.h, a.h) <= 18 && simulated.c >= 0.05 && a.c >= 0.05) ||
      (hueDistance(pProt.h, b.h) <= 18 && pProt.c >= 0.05 && b.c >= 0.05);
    const nativeClose = hueDistance(primaryOklch.h, rgbToOklch(status.r, status.g, status.b).h) <= 22 && primaryOklch.c >= 0.08;
    if (close || nativeClose) collision = true;
    void kind;
  };
  collideWith(semantic.success, "success");
  collideWith(semantic.danger, "danger");

  const white = { r: 255, g: 255, b: 255, a: 1 };
  const black = { r: 0, g: 0, b: 0, a: 1 };
  const whiteTextContrast = contrastRatio(white, fill);
  const blackTextContrast = contrastRatio(black, fill);
  const label = parseCssColor(primary.color);
  const usesWhite = Boolean(label && label.r > 230 && label.g > 230 && label.b > 230);
  const whiteTextFails = usesWhite && whiteTextContrast < 4.5;
  const dualPolarityFails = whiteTextContrast < 4.5 && blackTextContrast < 4.5;
  if (primaryOklch.c >= 0.08 && isGreenish(primaryOklch.h) && semantic.success) collision = true;
  if (primaryOklch.c >= 0.08 && isReddish(primaryOklch.h) && semantic.danger) collision = true;

  return {
    primaryHue: round4(primaryOklch.h),
    simulatedPrimaryHue: round4(simulated.h),
    successHue: empty.successHue === null ? null : round4(empty.successHue),
    dangerHue: empty.dangerHue === null ? null : round4(empty.dangerHue),
    warningHue: empty.warningHue === null ? null : round4(empty.warningHue),
    collision,
    whiteTextContrast: round4(whiteTextContrast),
    whiteTextFails,
    dualPolarityFails,
  };
}

function measurePopOut(
  visible: ExtractedNode[],
  primary: ExtractedNode | null,
): { ratio: number; primaryChroma: number; secondaryChroma: number; fails: boolean } {
  const primaryFill = primary ? sampleFill(primary) : null;
  const primaryChroma = primaryFill ? rgbToOklch(primaryFill.r, primaryFill.g, primaryFill.b).c : 0;
  const secondaries = visible.filter(
    (node) => node.interactive && !node.disabled && !node.inlineLink && node.selector !== primary?.selector,
  );
  const primaryHue = primaryFill ? rgbToOklch(primaryFill.r, primaryFill.g, primaryFill.b).h : 0;
  const competing = secondaries.filter((node) => {
    if (node.inNav || node.inHeader || node.inFooter) return false;
    const fill = sampleFill(node);
    if (!fill) return false;
    const oklch = rgbToOklch(fill.r, fill.g, fill.b);
    return oklch.c >= 0.1 && hueDistance(oklch.h, primaryHue) > 24;
  });
  const chromas = competing
    .map((node) => sampleFill(node))
    .filter((color): color is Rgba => color !== null)
    .map((color) => rgbToOklch(color.r, color.g, color.b).c);
  const secondaryChroma = chromas.length ? Math.max(...chromas) : 0;
  const ratio = primaryChroma / Math.max(secondaryChroma, 0.02);
  const fails =
    Boolean(primary && !primary.inNav && !primary.inHeader) &&
    primaryChroma >= 0.08 &&
    secondaryChroma >= 0.1 &&
    ratio < 1.25 &&
    competing.length >= 2;
  return {
    ratio: round4(ratio),
    primaryChroma: round4(primaryChroma),
    secondaryChroma: round4(secondaryChroma),
    fails,
  };
}

function measureElevation(
  visible: ExtractedNode[],
  bgL: number,
): { samples: number; violations: number; selector: string | null } {
  if (bgL >= 0.25) return { samples: 0, violations: 0, selector: null };
  const layers = visible.filter((node) => isElevated(node));
  let samples = 0;
  let violations = 0;
  let selector: string | null = null;
  for (const layer of layers) {
    const fill = sampleFill(layer) ?? parseCssColor(layer.effectiveBackground);
    if (!fill) continue;
    const parent = visible
      .filter((node) => node.selector !== layer.selector && containsBox(node.bbox, layer.bbox))
      .sort((a, b) => a.bbox.width * a.bbox.height - b.bbox.width * b.bbox.height)[0];
    const parentFill = parent ? sampleFill(parent) ?? parseCssColor(parent.effectiveBackground) : null;
    const parentL = parentFill ? rgbToOklch(parentFill.r, parentFill.g, parentFill.b).l : bgL;
    const layerL = rgbToOklch(fill.r, fill.g, fill.b).l;
    samples += 1;
    if (layerL + 0.008 < parentL) {
      violations += 1;
      selector ??= layer.selector;
    }
  }
  return { samples, violations, selector };
}

function measureHalation(
  visible: ExtractedNode[],
  bg: Rgba | null,
  bgL: number,
): { flag: boolean; contrast: number; words: number } {
  if (bgL >= 0.25 || !bg) return { flag: false, contrast: 0, words: 0 };
  let words = 0;
  let contrast = 0;
  let flag = false;
  for (const node of visible) {
    if (node.tag !== "p" || !node.hasDirectText) continue;
    const count = node.wordCount ?? 0;
    if (count < 80) continue;
    const fg = parseCssColor(node.color);
    const surface = parseCssColor(node.effectiveBackground) ?? bg;
    if (!fg || !surface) continue;
    const ratio = contrastRatio(fg, surface);
    const pureWhite = fg.r >= 250 && fg.g >= 250 && fg.b >= 250;
    const pureBlack = surface.r <= 5 && surface.g <= 5 && surface.b <= 5;
    words = Math.max(words, count);
    contrast = Math.max(contrast, ratio);
    if (pureWhite && pureBlack && ratio >= 20.5) flag = true;
  }
  return { flag, contrast: round4(contrast), words };
}

function pickPrimary(visible: ExtractedNode[]): ExtractedNode | null {
  const controls = visible.filter((node) => node.interactive && !node.disabled && !node.inlineLink && !node.inNav && !node.inHeader);
  const filled = (node: ExtractedNode) => {
    const fill = sampleFill(node);
    return Boolean(fill && rgbToOklch(fill.r, fill.g, fill.b).c >= 0.06);
  };
  return (
    controls.find((node) => node.tag === "button" && filled(node)) ??
    controls.find((node) => node.primaryControl && filled(node)) ??
    controls.find((node) => node.chroma >= 0.28) ??
    visible.find((node) => node.interactive && !node.disabled && !node.inlineLink) ??
    null
  );
}

function collectSemantic(visible: ExtractedNode[]): { success: Rgba | null; danger: Rgba | null; warning: Rgba | null } {
  let success: Rgba | null = null;
  let danger: Rgba | null = null;
  let warning: Rgba | null = null;
  for (const node of visible) {
    const blob = `${node.selector} ${node.name} ${node.text} ${node.role ?? ""}`;
    const fill = sampleFill(node) ?? parseCssColor(node.color);
    if (!fill) continue;
    const oklch = rgbToOklch(fill.r, fill.g, fill.b);
    if (!success && (SUCCESS_RE.test(blob) || (oklch.c >= 0.08 && isGreenish(oklch.h) && /status|badge|chip|pill/.test(blob)))) {
      success = fill;
    }
    if (!danger && (DANGER_RE.test(blob) || (oklch.c >= 0.08 && isReddish(oklch.h) && /status|badge|chip|pill|error/.test(blob)))) {
      danger = fill;
    }
    if (!warning && (WARNING_RE.test(blob) || (oklch.c >= 0.08 && oklch.h >= 70 && oklch.h <= 100 && /status|badge|chip|pill/.test(blob)))) {
      warning = fill;
    }
  }
  return { success, danger, warning };
}

function pageBackground(snapshot: PageSnapshot, visible: ExtractedNode[]): Rgba | null {
  const body = visible.find((node) => node.tag === "body") ?? visible.find((node) => node.bbox.width >= snapshot.viewport.width * 0.9 && node.bbox.y <= 2);
  return parseCssColor(body?.effectiveBackground ?? body?.backgroundColor ?? "") ?? parseCssColor(visible[0]?.effectiveBackground ?? "");
}

function sampleFill(node: ExtractedNode): Rgba | null {
  const bg = parseCssColor(node.backgroundColor);
  if (bg && bg.a >= 0.35) return bg;
  return parseCssColor(node.effectiveBackground);
}

function isElevated(node: ExtractedNode): boolean {
  const blob = `${node.selector} ${node.role ?? ""} ${node.tag}`.toLowerCase();
  if (/(dialog|modal|popover|drawer|menu|card|panel)/.test(blob)) return true;
  if (node.role === "dialog") return true;
  if (node.tag === "article") return true;
  return Boolean(node.boxShadow && node.boxShadow !== "none" && node.bbox.width >= 120 && node.bbox.height >= 64);
}

function isGreenish(hue: number): boolean {
  return hue >= 120 && hue <= 170;
}

function isReddish(hue: number): boolean {
  return hue <= 40 || hue >= 345;
}

export function whiteTextLuminanceGap(fill: Rgba): number {
  return relativeLuminance({ r: 255, g: 255, b: 255, a: 1 }) - relativeLuminance(fill);
}
