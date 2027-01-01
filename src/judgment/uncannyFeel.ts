import { containsBox } from "../analysis/geometry.js";
import { contrastRatio, parseCssColor } from "../color/parse.js";
import type { ExtractedNode, PageSnapshot } from "../types.js";
import { boxGap, visibleBorder } from "./geometry.js";
import { round4 } from "./math.js";
import type { UncannyFeelInvariant } from "./types.js";

const META_RE = /(muted|meta|caption|secondary|subtle|hint|timestamp|eyebrow)/i;
const BADGE_RE = /(badge|chip|pill|tag|status)/i;
const CARD_RE = /(card|panel|tile|row|item)/i;

export function computeUncannyFeel(snapshot: PageSnapshot): UncannyFeelInvariant {
  const visible = snapshot.nodes.filter((node) => !node.visuallyHidden && !node.occluded);
  const falseBottom = measureFalseBottom(snapshot, visible);
  const prisonBars = measurePrisonBars(visible);
  const spacingInversions = measureSpacingInversion(visible);
  const affordance = measureAffordance(visible);
  const hoverJitter = visible.filter(
    (node) =>
      (node.interactive || node.inNav || node.tag === "button" || node.tag === "a") &&
      (node.hoverWidthDelta ?? 0) >= 1 &&
      ((node.hoverFontWeight !== null && node.hoverFontWeight !== node.fontWeight) ||
        (node.hoverBorderWidth !== null && Math.abs((node.hoverBorderWidth ?? 0) - node.borderTopWidth) >= 0.5)),
  );
  const orphans = measureOrphans(visible);
  const nestedScrollTraps = measureNestedScroll(snapshot, visible);

  return {
    falseBottom: falseBottom.flag,
    falseBottomBoundary: falseBottom.boundary,
    peekCount: falseBottom.peekCount,
    prisonBarCount: prisonBars.count,
    prisonBarSelector: prisonBars.selector,
    prisonBarDelta: prisonBars.delta,
    spacingInversionCount: spacingInversions.count,
    spacingSelector: spacingInversions.selector,
    innerPad: spacingInversions.innerPad,
    outerGap: spacingInversions.outerGap,
    falseAffordanceCount: affordance.falseCount,
    falseAffordanceSelector: affordance.falseSelector,
    invisibleAffordanceCount: affordance.invisibleCount,
    invisibleAffordanceSelector: affordance.invisibleSelector,
    hoverJitterCount: hoverJitter.length,
    hoverJitterSelector: hoverJitter[0]?.selector ?? null,
    hoverWidthDelta: hoverJitter[0]?.hoverWidthDelta ?? 0,
    headlineOrphanCount: orphans.count,
    headlineOrphanSelector: orphans.selector,
    nestedScrollTrapCount: nestedScrollTraps.count,
    nestedScrollSelector: nestedScrollTraps.selector,
  };
}

function measureFalseBottom(
  snapshot: PageSnapshot,
  visible: ExtractedNode[],
): { flag: boolean; boundary: number | null; peekCount: number } {
  const vh = snapshot.viewport.height;
  const tall = snapshot.documentSize.height > vh * 1.25;
  const peekCount = visible.filter((node) => {
    const top = node.bbox.y;
    const bottom = node.bbox.y + node.bbox.height;
    return top < vh - 1 && bottom > vh + 2 && node.bbox.height >= 8 && node.bbox.width >= 12;
  }).length;
  const majors = visible.filter(
    (node) =>
      ["section", "article", "header", "footer", "main", "aside"].includes(node.tag) ||
      node.bbox.height >= vh * 0.45,
  );
  let boundary: number | null = null;
  for (const node of majors) {
    const edges = [node.bbox.y, node.bbox.y + node.bbox.height];
    for (const edge of edges) {
      if (Math.abs(edge - vh) <= 16) {
        boundary = round4(edge);
        break;
      }
    }
    if (boundary !== null) break;
  }
  return { flag: Boolean(tall && boundary !== null && peekCount === 0), boundary, peekCount };
}

function measurePrisonBars(visible: ExtractedNode[]): { count: number; selector: string | null; delta: number } {
  let count = 0;
  let selector: string | null = null;
  let delta = 0;
  const containers = visible.filter(
    (node) =>
      node.bbox.width >= 120 &&
      node.bbox.height >= 48 &&
      (visibleBorder(node.borderColor, node.borderTopWidth) || node.borderTopWidth >= 1),
  );
  for (const container of containers) {
    const bg = parseCssColor(container.effectiveBackground) ?? parseCssColor(container.backgroundColor);
    const border = parseCssColor(container.borderColor);
    if (!bg || !border || border.a < 0.2) continue;
    const meta = visible.find(
      (node) =>
        node.selector !== container.selector &&
        containsBox(container.bbox, node.bbox) &&
        node.hasDirectText &&
        !node.heading &&
        !node.interactive &&
        (META_RE.test(`${node.selector} ${node.name}`) || node.fontSize <= 13 || (node.contrastRatio ?? 12) < 7),
    );
    if (!meta) continue;
    const metaColor = parseCssColor(meta.color);
    if (!metaColor) continue;
    const borderContrast = contrastRatio(border, bg);
    const metaContrast = contrastRatio(metaColor, bg);
    const gap = borderContrast - metaContrast;
    if (gap > 0.5 && borderContrast >= 3) {
      count += 1;
      if (!selector) {
        selector = container.selector;
        delta = round4(gap);
      }
    }
  }
  return { count, selector, delta };
}

function measureSpacingInversion(visible: ExtractedNode[]): {
  count: number;
  selector: string | null;
  innerPad: number;
  outerGap: number;
} {
  const cards = visible.filter((node) => isCardLike(node));
  let count = 0;
  let selector: string | null = null;
  let innerPad = 0;
  let outerGap = 0;
  for (let i = 0; i < cards.length; i += 1) {
    const card = cards[i]!;
    const siblings = cards.filter((other, index) => index !== i && sameSiblingBand(card, other));
    if (siblings.length === 0) continue;
    const nearest = siblings.reduce((best, other) => (boxGap(card.bbox, other.bbox) < boxGap(card.bbox, best.bbox) ? other : best));
    const gap = boxGap(card.bbox, nearest.bbox);
    if (gap < 1) continue;
    const pad = Math.max(card.paddingTop ?? 0, card.paddingLeft ?? 0, card.paddingRight ?? 0, card.paddingBottom ?? 0);
    if (pad > gap * 1.25 && pad - gap >= 6) {
      count += 1;
      if (!selector) {
        selector = card.selector;
        innerPad = round4(pad);
        outerGap = round4(gap);
      }
    }
  }
  return { count, selector, innerPad, outerGap };
}

function measureAffordance(visible: ExtractedNode[]): {
  falseCount: number;
  falseSelector: string | null;
  invisibleCount: number;
  invisibleSelector: string | null;
} {
  const buttons = visible.filter((node) => isButtonChrome(node));
  const staticPills = visible.filter((node) => isStaticPill(node));
  let falseCount = 0;
  let falseSelector: string | null = null;
  for (const pill of staticPills) {
    const twin = buttons.find((button) => sameChrome(pill, button));
    if (!twin) continue;
    falseCount += 1;
    falseSelector ??= pill.selector;
  }

  let invisibleCount = 0;
  let invisibleSelector: string | null = null;
  for (const node of visible) {
    if (!isInvisibleCandidate(node)) continue;
    if (hasVisualCue(node)) continue;
    invisibleCount += 1;
    invisibleSelector ??= node.selector;
  }
  return { falseCount, falseSelector, invisibleCount, invisibleSelector };
}

function measureOrphans(visible: ExtractedNode[]): { count: number; selector: string | null } {
  let count = 0;
  let selector: string | null = null;
  for (const node of visible) {
    const title = node.heading || node.fontSize >= 20;
    if (!title) continue;
    if ((node.wordCount ?? 0) < 4 || (node.lineCount ?? 1) < 2) continue;
    const prev = node.prevLineWidth ?? 0;
    const last = node.lastLineWidth ?? 0;
    if (prev <= 0) continue;
    const singleOrShort = (node.lastLineWords ?? 1) <= 1 || last <= prev * 0.2;
    if (singleOrShort && last <= prev * 0.2) {
      count += 1;
      selector ??= node.selector;
    }
  }
  return { count, selector };
}

function measureNestedScroll(snapshot: PageSnapshot, visible: ExtractedNode[]): { count: number; selector: string | null } {
  const pageScrolls = snapshot.documentSize.height > snapshot.viewport.height + 24;
  if (!pageScrolls) return { count: 0, selector: null };
  let count = 0;
  let selector: string | null = null;
  for (const node of visible) {
    if (node.inNav || node.inHeader || node.inFooter || node.tag === "aside" || node.tag === "nav") continue;
    if (/(aside|sidebar|nav|menu)/i.test(`${node.selector} ${node.parentSelector ?? ""}`)) continue;
    const overflow = `${node.overflowY} ${node.overflowX}`;
    if (!/(auto|scroll)/.test(overflow)) continue;
    if ((node.scrollHeight ?? 0) <= (node.clientHeight ?? 0) + 24) continue;
    if (hasScrollCue(node)) continue;
    count += 1;
    selector ??= node.selector;
  }
  return { count, selector };
}

function isCardLike(node: ExtractedNode): boolean {
  if (node.interactive || node.heading) return false;
  if (node.bbox.width < 120 || node.bbox.height < 64) return false;
  return (
    node.tag === "article" ||
    node.tag === "li" ||
    CARD_RE.test(`${node.selector} ${node.name}`) ||
    visibleBorder(node.borderColor, node.borderTopWidth) ||
    Boolean(node.boxShadow && node.boxShadow !== "none")
  );
}

function sameSiblingBand(a: ExtractedNode, b: ExtractedNode): boolean {
  const sameRow = Math.abs(a.bbox.y - b.bbox.y) <= 12;
  const sameCol = Math.abs(a.bbox.x - b.bbox.x) <= 12;
  return sameRow || sameCol;
}

function isButtonChrome(node: ExtractedNode): boolean {
  if (!node.interactive || node.inlineLink || node.disabled) return false;
  if (node.tag === "button" || node.role === "button" || node.primaryControl) return true;
  return filledOrBordered(node) && node.bbox.height >= 28 && node.bbox.height <= 56;
}

function isStaticPill(node: ExtractedNode): boolean {
  if (node.interactive || node.clickable) return false;
  if (node.bbox.height > 36 || node.bbox.width > 200) return false;
  const named = BADGE_RE.test(`${node.selector} ${node.name} ${node.text}`);
  const pillShape = node.borderRadius >= node.bbox.height / 2 - 1 && node.bbox.height <= 32;
  return (named || pillShape) && node.hasDirectText;
}

function sameChrome(a: ExtractedNode, b: ExtractedNode): boolean {
  const fillA = normalizeColor(a.backgroundColor);
  const fillB = normalizeColor(b.backgroundColor);
  const borderA = `${normalizeColor(a.borderColor)}:${Math.round(a.borderTopWidth)}`;
  const borderB = `${normalizeColor(b.borderColor)}:${Math.round(b.borderTopWidth)}`;
  const radiusClose = Math.abs(a.borderRadius - b.borderRadius) <= 2;
  return fillA === fillB && fillA !== "transparent" && borderA === borderB && radiusClose;
}

function isInvisibleCandidate(node: ExtractedNode): boolean {
  if (!(node.clickable || node.interactive || node.cursor === "pointer")) return false;
  if (node.disabled || node.inlineLink || node.decorative) return false;
  if (node.inNav || node.inHeader || node.inFooter) return false;
  if (["button", "input", "select", "textarea", "svg", "img", "path", "a"].includes(node.tag)) return false;
  if (node.primaryControl) return false;
  if (/(^|[\s>])a([\s>]|$)/.test(node.selector) || /(^|[\s>])a([\s>]|$)/.test(node.parentSelector ?? "")) return false;
  const cardOrRow =
    node.tag === "article" ||
    node.tag === "tr" ||
    CARD_RE.test(`${node.selector} ${node.name}`) ||
    (node.cursor === "pointer" && node.bbox.width >= 220 && node.bbox.height >= 48 && !node.interactive);
  return cardOrRow;
}

function hasVisualCue(node: ExtractedNode): boolean {
  if ((node.textDecorationLine || "").includes("underline")) return true;
  if (node.hasChevron) return true;
  if (visibleBorder(node.borderColor, node.borderTopWidth)) return true;
  if (node.hoverVisualDelta) return true;
  if (node.boxShadow && node.boxShadow !== "none") return true;
  return false;
}

function hasScrollCue(node: ExtractedNode): boolean {
  if (visibleBorder(node.borderColor, node.borderTopWidth)) return true;
  if (node.boxShadow && node.boxShadow !== "none") return true;
  if ((node.clientWidth ?? 0) + 8 < node.bbox.width) return true;
  return false;
}

function filledOrBordered(node: ExtractedNode): boolean {
  const bg = parseCssColor(node.backgroundColor);
  return Boolean((bg && bg.a >= 0.08) || visibleBorder(node.borderColor, node.borderTopWidth));
}

function normalizeColor(value: string): string {
  const parsed = parseCssColor(value);
  if (!parsed || parsed.a < 0.08) return "transparent";
  return `${parsed.r},${parsed.g},${parsed.b}`;
}
