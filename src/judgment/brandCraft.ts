import { containsBox } from "../analysis/geometry.js";
import type { ExtractedNode, PageSnapshot } from "../types.js";
import { visibleBorder, visibleShadow } from "./geometry.js";
import { mean, round4 } from "./math.js";
import type { BrandCraftInvariant } from "./types.js";

const PILL_RE = /(badge|chip|pill|eyebrow|kicker|tag)/i;
const HERO_RE = /(hero|banner|masthead|jumbo)/i;

export function computeBrandCraft(snapshot: PageSnapshot): BrandCraftInvariant {
  const visible = snapshot.nodes.filter(
    (node) => !node.visuallyHidden && !node.occluded && node.bbox.y <= snapshot.viewport.height + 8,
  );

  let gradientCount = 0;
  let glowCount = 0;
  let chromeGradientGlow = 0;
  for (const node of visible) {
    const gradient = hasGradient(node.backgroundImage);
    const glow = hasColoredGlow(node.boxShadow);
    if (gradient) gradientCount += 1;
    if (glow) glowCount += 1;
    if ((gradient || glow) && isChrome(node) && !isHero(node, snapshot)) chromeGradientGlow += 1;
  }

  const pills = visible.filter((node) => isPill(node));
  const headingActions = visible.filter((node) => node.heading || (node.interactive && !node.inlineLink && !node.inFooter));
  const pillInflation = pills.length / Math.max(1, headingActions.length);

  const cards = cardContainers(visible);
  let radiusViolations = 0;
  let radiusSampleCount = 0;
  const residuals: number[] = [];
  for (const outer of cards) {
    const inner = cards.find(
      (candidate) =>
        candidate.selector !== outer.selector &&
        containsBox(outer.bbox, candidate.bbox) &&
        candidate.bbox.width * candidate.bbox.height < outer.bbox.width * outer.bbox.height - 16,
    );
    if (!inner) continue;
    radiusSampleCount += 1;
    const padding = Math.max(0, inner.bbox.x - outer.bbox.x, inner.bbox.y - outer.bbox.y);
    const expectedInner = Math.max(0, outer.borderRadius - padding);
    const residual = Math.abs(inner.borderRadius - expectedInner);
    residuals.push(residual);
    if (outer.borderRadius >= 12 && inner.borderRadius >= 12 && residual > 8 && Math.abs(outer.borderRadius - inner.borderRadius) <= 4) {
      radiusViolations += 1;
    }
  }

  const monotoneCards = countMonotoneCards(cards, visible);
  const gradientGlowScore = Math.min(1, chromeGradientGlow / 4);
  const pillScore = Math.min(1, Math.max(0, pillInflation - 0.6) / 1.2);
  const radiusScore = radiusSampleCount === 0 ? 0 : Math.min(1, radiusViolations / Math.max(1, radiusSampleCount));
  const monotoneScore = cards.length < 3 ? 0 : Math.min(1, monotoneCards / Math.max(3, cards.length));
  const slopScore = 0.3 * gradientGlowScore + 0.25 * pillScore + 0.2 * radiusScore + 0.25 * monotoneScore;

  return {
    gradientCount,
    glowCount,
    chromeGradientGlow,
    pillCount: pills.length,
    headingActionCount: headingActions.length,
    pillInflation: round4(pillInflation),
    radiusViolations,
    radiusSampleCount,
    meanRadiusResidual: round4(residuals.length ? mean(residuals) : 0),
    monotoneCards,
    cardSampleCount: cards.length,
    slopScore: round4(slopScore),
  };
}

function hasGradient(backgroundImage: string): boolean {
  return /gradient\(/i.test(backgroundImage || "");
}

function hasColoredGlow(boxShadow: string): boolean {
  if (!boxShadow || boxShadow === "none") return false;
  const blur = boxShadow.match(/(-?\d+(?:\.\d+)?)px\s+(-?\d+(?:\.\d+)?)px\s+(\d+(?:\.\d+)?)px/);
  const blurPx = blur ? Number(blur[3]) : 0;
  if (blurPx < 16) return false;
  if (/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/.test(boxShadow)) {
    const match = boxShadow.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/);
    if (!match) return false;
    const r = Number(match[1]);
    const g = Number(match[2]);
    const b = Number(match[3]);
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    return max - min >= 28;
  }
  return /(#(?:[0-9a-f]{3,8})|hsl|oklch|color\()/i.test(boxShadow);
}

function isChrome(node: ExtractedNode): boolean {
  return node.inHeader || node.inNav || node.inFooter || node.bbox.height <= 72;
}

function isHero(node: ExtractedNode, snapshot: PageSnapshot): boolean {
  if (HERO_RE.test(`${node.selector} ${node.name}`)) return true;
  return node.bbox.y <= 8 && node.bbox.height >= snapshot.viewport.height * 0.28 && node.bbox.width >= snapshot.viewport.width * 0.6;
}

function isPill(node: ExtractedNode): boolean {
  if (PILL_RE.test(`${node.selector} ${node.name} ${node.text}`)) return node.bbox.height <= 32;
  const pillShape = node.borderRadius >= node.bbox.height / 2 - 1 && node.bbox.height <= 32 && node.bbox.width <= 180;
  return pillShape && !node.interactive && node.hasDirectText && (node.text || "").trim().length <= 24;
}

function cardContainers(nodes: ExtractedNode[]): ExtractedNode[] {
  return nodes.filter(
    (node) =>
      !node.interactive &&
      node.bbox.width >= 140 &&
      node.bbox.height >= 72 &&
      (visibleBorder(node.borderColor, node.borderTopWidth) || visibleShadow(node.boxShadow) || node.tag === "article" || node.tag === "li"),
  );
}

function countMonotoneCards(cards: ExtractedNode[], nodes: ExtractedNode[]): number {
  if (cards.length < 3) return 0;
  const signatures = cards.map((card) => {
    const children = nodes.filter((node) => node.selector !== card.selector && containsBox(card.bbox, node.bbox));
    const centered = children.filter((node) => isCentered(node, card)).length;
    const widths = Math.round(card.bbox.width / 8) * 8;
    const heights = Math.round(card.bbox.height / 8) * 8;
    return `${widths}x${heights}:${children.length}:${centered}`;
  });
  const counts = new Map<string, number>();
  for (const signature of signatures) counts.set(signature, (counts.get(signature) ?? 0) + 1);
  let monotone = 0;
  for (const count of counts.values()) {
    if (count >= 3) monotone = Math.max(monotone, count);
  }
  const centeredCards = cards.filter((card) => {
    const children = nodes.filter((node) => containsBox(card.bbox, node.bbox) && (node.heading || node.hasDirectText));
    return children.length > 0 && children.every((node) => isCentered(node, card));
  });
  if (centeredCards.length >= 3 && monotone >= 3) return Math.max(monotone, centeredCards.length);
  return monotone >= 3 ? monotone : 0;
}

function isCentered(node: ExtractedNode, card: ExtractedNode): boolean {
  if ((node.textAlign || "").includes("center")) return true;
  const nodeMid = node.bbox.x + node.bbox.width / 2;
  const cardMid = card.bbox.x + card.bbox.width / 2;
  return Math.abs(nodeMid - cardMid) <= 10 && node.bbox.width < card.bbox.width * 0.82;
}
