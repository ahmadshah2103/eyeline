import type { ExtractedNode, PageSnapshot } from "../types.js";
import { boxGap } from "./geometry.js";
import { isDestructive } from "./colorHarmony.js";
import { round4 } from "./math.js";
import type { InteractionSafetyInvariant } from "./types.js";

export function computeInteractionSafety(snapshot: PageSnapshot, destructiveGap: number): InteractionSafetyInvariant {
  const controls = snapshot.nodes.filter(
    (node) => node.interactive && !node.disabled && !node.occluded && !node.visuallyHidden && !node.inlineLink,
  );
  const destructive = controls.filter((node) => isDestructive(node) || isDangerStyled(node));
  const safePrimary = controls.filter((node) => isSafePrimary(node));
  let adjacentHazards = 0;
  let minDestructiveGap: number | null = null;
  let hazardSelector: string | null = null;

  for (const danger of destructive) {
    for (const safe of safePrimary) {
      if (safe.selector === danger.selector) continue;
      const gap = boxGap(danger.bbox, safe.bbox);
      minDestructiveGap = minDestructiveGap === null ? gap : Math.min(minDestructiveGap, gap);
      if (gap > 0 && gap < destructiveGap && similarProminence(danger, safe)) {
        adjacentHazards += 1;
        hazardSelector = danger.selector;
      }
    }
  }

  const focus = snapshot.focusVisible ?? {
    stylesheetReadable: false,
    explicitOutlineReset: false,
    replacementRuleCount: 0,
    outlineNoneInteractive: 0,
    interactiveCount: 0,
  };
  const focusVisibleOk =
    !focus.stylesheetReadable ||
    focus.replacementRuleCount > 0 ||
    !focus.explicitOutlineReset ||
    focus.interactiveCount === 0;
  const focusEvidence = focusVisibleOk
    ? `Focus-visible replacement rules=${focus.replacementRuleCount}, outline reset=${focus.explicitOutlineReset}.`
    : `Explicit outline reset with ${focus.replacementRuleCount} replacement :focus-visible/:focus rules across ${focus.interactiveCount} controls.`;

  return {
    destructiveCount: destructive.length,
    adjacentHazards,
    minDestructiveGap: minDestructiveGap === null ? null : round4(minDestructiveGap),
    hazardSelector,
    focusVisibleOk,
    focusEvidence,
  };
}

function isDangerStyled(node: ExtractedNode): boolean {
  if (node.hue === null) return false;
  const reddish = node.hue <= 18 || node.hue >= 345;
  return reddish && node.chroma >= 0.45 && node.saturation >= 0.45 && /\b(cancel|stop|no)\b/i.test(`${node.name} ${node.text}`);
}

function isSafePrimary(node: ExtractedNode): boolean {
  if (isDestructive(node) || isDangerStyled(node)) return false;
  return node.primaryControl || node.chroma >= 0.28 || node.tag === "button";
}

function similarProminence(a: ExtractedNode, b: ExtractedNode): boolean {
  const widthRatio = Math.min(a.bbox.width, b.bbox.width) / Math.max(a.bbox.width, b.bbox.width, 1);
  const heightRatio = Math.min(a.bbox.height, b.bbox.height) / Math.max(a.bbox.height, b.bbox.height, 1);
  const chromaClose = Math.abs(a.chroma - b.chroma) <= 0.28;
  return widthRatio >= 0.72 && heightRatio >= 0.72 && chromaClose;
}
