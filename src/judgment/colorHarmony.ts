import { hueDistance, parseCssColor, rgbToOklch } from "../color/parse.js";
import type { ExtractedNode, PageSnapshot } from "../types.js";
import { clusterCount, mean, round4 } from "./math.js";
import type { ColorHarmonyInvariant } from "./types.js";

const DESTRUCTIVE_RE = /^(delete|remove|reset|destroy|revoke|discard|cancel subscription)\b/i;

export function computeColorHarmony(snapshot: PageSnapshot): ColorHarmonyInvariant {
  const samples = snapshot.nodes
    .filter((node) => !node.visuallyHidden && !node.occluded && !node.decorative)
    .map((node) => sampleColor(node))
    .filter((sample): sample is NonNullable<typeof sample> => sample !== null);

  const saturated = samples.filter((sample) => sample.c >= 0.08 && sample.l >= 0.25 && sample.l <= 0.88);
  const hues = saturated.map((sample) => sample.h);
  const hueClusterCount = clusterCount(
    hues.map((hue) => hue),
    22,
  );
  const chromas = saturated.map((sample) => sample.c);
  const chromaSpread = chromas.length === 0 ? 0 : Math.max(...chromas) - Math.min(...chromas);
  const meanChroma = chromas.length === 0 ? 0 : mean(chromas);

  const destructive = snapshot.nodes.filter((node) => isDestructive(node));
  const primaries = snapshot.nodes.filter((node) => isPrimaryChrome(node));
  let semanticCollision = false;
  let collisionHue: number | null = null;
  for (const danger of destructive) {
    const dangerColor = sampleColor(danger);
    if (!dangerColor || dangerColor.c < 0.07) continue;
    for (const primary of primaries) {
      if (primary.selector === danger.selector) continue;
      const primaryColor = sampleColor(primary);
      if (!primaryColor || primaryColor.c < 0.07) continue;
      if (hueDistance(dangerColor.h, primaryColor.h) <= 24 && isReddish(dangerColor.h) && isReddish(primaryColor.h)) {
        semanticCollision = true;
        collisionHue = round4(dangerColor.h);
        break;
      }
    }
    if (semanticCollision) break;
  }

  const competingAccents = hueClusterCount;
  const highChromaBrand = hueClusterCount <= 2 && meanChroma >= 0.12 && saturated.length >= 2;

  return {
    hueClusterCount,
    chromaSpread: round4(chromaSpread),
    meanChroma: round4(meanChroma),
    semanticCollision,
    collisionHue,
    destructiveCount: destructive.length,
    competingAccents,
    highChromaBrand,
    sampleCount: samples.length,
  };
}

function sampleColor(node: ExtractedNode): { l: number; c: number; h: number } | null {
  const painted = parseCssColor(node.backgroundColor) ?? parseCssColor(node.color);
  if (!painted || painted.a < 0.35) return null;
  return rgbToOklch(painted.r, painted.g, painted.b);
}

export function isDestructive(node: ExtractedNode): boolean {
  const label = `${node.name || node.text}`.trim().toLowerCase();
  if (!label || label.length > 28) return false;
  if (/^remove from\b/.test(label)) return false;
  return DESTRUCTIVE_RE.test(label);
}

function isPrimaryChrome(node: ExtractedNode): boolean {
  if (!node.interactive || node.disabled) return false;
  if (isDestructive(node)) return false;
  return node.primaryControl || node.chroma >= 0.32 || node.inHeader || node.inNav;
}

function isReddish(hue: number): boolean {
  return hue <= 40 || hue >= 345;
}
