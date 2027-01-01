import { area } from "../analysis/geometry.js";
import type { ExtractedNode, PageSnapshot } from "../types.js";
import { fittsIndex, hickHymanBits, round4 } from "./math.js";
import type { ActionGroupFriction, FrictionInvariant } from "./types.js";

export function computeFriction(snapshot: PageSnapshot): FrictionInvariant {
  const groups = actionGroups(snapshot).map((group) => ({
    id: group.id,
    choiceCount: group.nodes.length,
    hickBits: round4(hickHymanBits(group.nodes.length)),
  }));
  const maxHickBits = groups.reduce((max, group) => Math.max(max, group.hickBits), 0);
  const primary = primaryTransition(snapshot);
  const chromePixels = snapshot.nodes
    .filter((node) => node.inHeader || node.inNav || node.inFooter)
    .reduce((sum, node) => sum + area(node.bbox), 0);
  const contentPixels = snapshot.nodes
    .filter((node) => node.inMain && !node.inHeader && !node.inNav)
    .reduce((sum, node) => sum + area(node.bbox), 0);
  const formFieldCount = snapshot.nodes.filter((node) => isFormField(node)).length;

  return {
    groups,
    maxHickBits: round4(maxHickBits),
    fittsIndex: primary ? round4(primary.index) : null,
    fittsDistance: primary ? round4(primary.distance) : null,
    fittsWidth: primary ? round4(primary.width) : null,
    chromePixels: Math.round(chromePixels),
    contentPixels: Math.round(contentPixels),
    chromeToContent: round4(contentPixels <= 0 ? (chromePixels > 0 ? 1 : 0) : chromePixels / contentPixels),
    formFieldCount,
  };
}

function actionGroups(snapshot: PageSnapshot): Array<{ id: string; nodes: ExtractedNode[] }> {
  const visible = snapshot.nodes.filter(
    (node) => node.interactive && !node.disabled && !node.occluded && !node.inlineLink && !node.visuallyHidden && !node.inFooter,
  );
  return [
    { id: "header", nodes: visible.filter((node) => node.inHeader) },
    { id: "nav", nodes: visible.filter((node) => node.inNav && !node.inHeader) },
    { id: "main", nodes: visible.filter((node) => node.inMain && !node.inHeader && !node.inNav) },
  ].filter((group) => group.nodes.length > 0);
}

function primaryTransition(snapshot: PageSnapshot): { index: number; distance: number; width: number } | null {
  const candidates = snapshot.nodes.filter(
    (node) =>
      node.interactive &&
      !node.disabled &&
      !node.inlineLink &&
      !node.inNav &&
      (node.primaryControl || node.tag === "button" || node.chroma >= 0.3),
  );
  const target = candidates.sort((a, b) => area(b.bbox) * (0.4 + b.chroma) - area(a.bbox) * (0.4 + a.chroma))[0];
  if (!target) return null;
  const originX = snapshot.viewport.width / 2;
  const originY = Math.min(72, snapshot.viewport.height * 0.12);
  const cx = target.bbox.x + target.bbox.width / 2;
  const cy = target.bbox.y + target.bbox.height / 2;
  const distance = Math.hypot(cx - originX, cy - originY);
  const width = Math.max(1, Math.min(target.bbox.width, target.bbox.height));
  return { index: fittsIndex(distance, width), distance, width };
}

function isFormField(node: ExtractedNode): boolean {
  return ["input", "select", "textarea"].includes(node.tag) && !node.visuallyHidden && !node.disabled;
}

export function summarizeGroups(groups: ActionGroupFriction[]): string {
  return groups.map((group) => `${group.id}:${group.choiceCount}/${group.hickBits.toFixed(2)}b`).join(", ");
}
