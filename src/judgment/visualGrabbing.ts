import { containsBox } from "../analysis/geometry.js";
import { parseCssColor, rgbToOklch } from "../color/parse.js";
import type { ExtractedNode, PageSnapshot } from "../types.js";
import { visibleBorder, visibleShadow } from "./geometry.js";
import { round4 } from "./math.js";
import type { VisualGrabbingInvariant } from "./types.js";

const EMPTY_RE = /\b(no results|nothing here|empty|get started|no items)\b/i;
const KPI_RE = /^[\d$€£¥+%.,\s]+$/;
const NUMERIC_RE = /^[$€£¥]?\s*-?\d[\d,.\s]*%?$/;

export function computeVisualGrabbing(snapshot: PageSnapshot): VisualGrabbingInvariant {
  const visible = snapshot.nodes.filter(
    (node) => !node.visuallyHidden && !node.occluded && node.bbox.y <= snapshot.viewport.height + 8,
  );
  const cards = visible.filter((node) => isCard(node));
  const rtl = (snapshot.dir ?? "ltr") === "rtl";
  let anchoredCount = 0;
  let centeredCount = 0;
  let exemptCount = 0;
  let huntingCards = 0;
  const railXs: number[] = [];

  for (const card of cards) {
    const children = visible.filter(
      (node) => node.selector !== card.selector && containsBox(card.bbox, node.bbox) && (node.heading || node.hasDirectText || node.interactive),
    );
    if (isExempt(card, children)) {
      exemptCount += 1;
      continue;
    }
    const primary = pickPrimary(children);
    if (!primary) {
      exemptCount += 1;
      continue;
    }
    const inset = rtl
      ? card.bbox.x + card.bbox.width - (primary.bbox.x + primary.bbox.width) - (card.paddingRight ?? 0)
      : primary.bbox.x - card.bbox.x - (card.paddingLeft ?? 0);
    const centered = isCenteredText(primary, card);
    const anchored = !centered && inset <= 28;
    if (anchored) anchoredCount += 1;
    if (centered) {
      centeredCount += 1;
      huntingCards += 1;
    }
    railXs.push(rtl ? primary.bbox.x + primary.bbox.width : primary.bbox.x);
  }

  const scored = anchoredCount + centeredCount;
  const cornerAnchorRatio = scored === 0 ? 1 : anchoredCount / scored;
  const scanRailVariance = columnRailVariance(cards, railXs, rtl);
  if (scanRailVariance > 180) huntingCards += 1;

  const saccade = measureSaccade(visible, rtl);
  const parafoveal = measureParafoveal(visible);
  const figureGroundMisses = measureFigureGround(visible, snapshot);
  const iconAlign = measureIconAlign(visible);
  const thumb = measureThumbZone(snapshot, visible);
  const ellipsisCliffs = measureEllipsis(visible);

  return {
    cardCount: cards.length,
    anchoredCount,
    centeredCount,
    exemptCount,
    cornerAnchorRatio: round4(cornerAnchorRatio),
    scanRailVariance: round4(scanRailVariance),
    scanRailSamples: railXs.length,
    huntingCards,
    saccadeDistance: round4(saccade.distance),
    saccadeReversals: saccade.reversals,
    saccadeAnchors: saccade.anchors,
    listRowCount: parafoveal.rowCount,
    missingDiscriminators: parafoveal.missingDiscriminators,
    numericMisalign: parafoveal.numericMisalign,
    figureGroundMisses,
    iconAlignMisses: iconAlign.misses,
    iconAlignSamples: iconAlign.samples,
    thumbZoneRisk: thumb.risk,
    primaryCtaSelector: thumb.selector,
    ellipsisCliffs,
  };
}

function isCard(node: ExtractedNode): boolean {
  if (node.interactive || node.inHeader || node.inNav || node.inFooter) return false;
  if (node.bbox.width < 140 || node.bbox.height < 64) return false;
  return (
    node.tag === "article" ||
    node.tag === "li" ||
    visibleBorder(node.borderColor, node.borderTopWidth ?? 0) ||
    visibleShadow(node.boxShadow)
  );
}

function isExempt(card: ExtractedNode, children: ExtractedNode[]): boolean {
  const text = `${card.name} ${card.text} ${children.map((child) => child.text).join(" ")}`.trim();
  if (EMPTY_RE.test(text)) return true;
  if (children.length === 0) return true;
  const textChildren = children.filter((child) => child.hasDirectText || child.heading);
  if (textChildren.length === 0) return true;
  if (textChildren.length === 1 && KPI_RE.test((textChildren[0]?.text || "").trim()) && card.bbox.height <= 140) return true;
  if (card.bbox.y <= 12 && card.bbox.height <= 180 && textChildren.length <= 2) return true;
  return false;
}

function pickPrimary(children: ExtractedNode[]): ExtractedNode | null {
  const heading = children.find((child) => child.heading);
  if (heading) return heading;
  return children.find((child) => child.hasDirectText) ?? children[0] ?? null;
}

function isCenteredText(node: ExtractedNode, card: ExtractedNode): boolean {
  if ((node.textAlign || "").includes("center") || (card.textAlign || "").includes("center")) return true;
  const nodeMid = node.bbox.x + node.bbox.width / 2;
  const cardMid = card.bbox.x + card.bbox.width / 2;
  const leftInset = node.bbox.x - card.bbox.x;
  const rightInset = card.bbox.x + card.bbox.width - (node.bbox.x + node.bbox.width);
  return Math.abs(nodeMid - cardMid) <= 12 && Math.abs(leftInset - rightInset) <= 16 && node.bbox.width < card.bbox.width * 0.86;
}

function columnRailVariance(cards: ExtractedNode[], _railXs: number[], rtl: boolean): number {
  const columns: number[][] = [];
  for (const card of cards) {
    const x = rtl ? card.bbox.x + card.bbox.width : card.bbox.x;
    const column = columns.find((entry) => Math.abs((entry[0] ?? 0) - x) <= 36);
    if (column) column.push(x);
    else columns.push([x]);
  }
  const stacked = columns.filter((column) => column.length >= 3);
  if (stacked.length === 0) return 0;
  return Math.max(...stacked.map((column) => variance(column)));
}

function variance(values: number[]): number {
  if (values.length < 2) return 0;
  const avg = values.reduce((sum, value) => sum + value, 0) / values.length;
  return values.reduce((sum, value) => sum + (value - avg) ** 2, 0) / values.length;
}

function measureSaccade(nodes: ExtractedNode[], rtl: boolean): { distance: number; reversals: number; anchors: number } {
  const anchors = nodes
    .filter((node) => (node.heading || (node.interactive && node.primaryControl) || (node.interactive && node.chroma >= 0.3)) && !node.inlineLink && !node.inFooter)
    .sort((a, b) => a.bbox.y - b.bbox.y || (rtl ? b.bbox.x - a.bbox.x : a.bbox.x - b.bbox.x))
    .slice(0, 18);
  let distance = 0;
  let reversals = 0;
  let prevDx = 0;
  for (let i = 1; i < anchors.length; i += 1) {
    const prev = anchors[i - 1]!;
    const next = anchors[i]!;
    const dx = next.bbox.x + next.bbox.width / 2 - (prev.bbox.x + prev.bbox.width / 2);
    const dy = next.bbox.y + next.bbox.height / 2 - (prev.bbox.y + prev.bbox.height / 2);
    distance += Math.hypot(dx, dy);
    if (prevDx !== 0 && dx !== 0 && Math.sign(dx) !== Math.sign(prevDx) && Math.abs(dx) > 48) reversals += 1;
    if (Math.abs(dx) > 24) prevDx = dx;
  }
  return { distance, reversals, anchors: anchors.length };
}

function measureParafoveal(nodes: ExtractedNode[]): { rowCount: number; missingDiscriminators: number; numericMisalign: number } {
  const rows = nodes.filter((node) => node.tag === "tr" || (node.tag === "li" && node.bbox.height <= 56));
  const uniqueRows = rows;
  if (uniqueRows.length < 5) return { rowCount: uniqueRows.length, missingDiscriminators: 0, numericMisalign: 0 };

  let missingDiscriminators = 0;
  for (const row of uniqueRows) {
    const children = nodes.filter((node) => node.selector !== row.selector && containsBox(row.bbox, node.bbox));
    const hasDot = children.some((node) => node.bbox.width <= 14 && node.bbox.height <= 14 && (node.chroma >= 0.2 || node.borderRadius >= 4));
    const hasBadge = children.some((node) => /(badge|chip|status|pill)/i.test(`${node.selector} ${node.name}`) || (node.borderRadius >= 8 && node.bbox.height <= 24));
    const hasBoldLead = children.some((node) => node.fontWeight >= 600 && node.hasDirectText);
    if (!hasDot && !hasBadge && !hasBoldLead) missingDiscriminators += 1;
  }

  const numeric = nodes.filter((node) => NUMERIC_RE.test((node.text || "").trim()) && node.hasDirectText);
  let numericMisalign = 0;
  if (numeric.length >= 5) {
    const rights = numeric.map((node) => node.bbox.x + node.bbox.width);
    const rightVar = variance(rights);
    const tabular = numeric.filter((node) => /tabular-nums|lining-nums/.test(node.fontVariantNumeric || "") || (node.textAlign || "").includes("right"));
    if (rightVar > 36 && tabular.length < numeric.length * 0.5) numericMisalign = numeric.length;
  }

  const wall = missingDiscriminators >= Math.ceil(uniqueRows.length * 0.8) ? missingDiscriminators : 0;
  return { rowCount: uniqueRows.length, missingDiscriminators: wall, numericMisalign };
}

function measureFigureGround(nodes: ExtractedNode[], snapshot: PageSnapshot): number {
  let misses = 0;
  for (const node of nodes) {
    const container =
      node.tag === "dialog" ||
      node.role === "dialog" ||
      /(popover|dialog|modal)/i.test(`${node.selector} ${node.role ?? ""}`) ||
      (node.tag === "article" && isCard(node));
    if (!container) continue;
    if (visibleBorder(node.borderColor, node.borderTopWidth ?? 0) || visibleShadow(node.boxShadow)) continue;
    const self = surfaceL(node.backgroundColor) ?? surfaceL(node.effectiveBackground);
    const parent = parentSurfaceL(node, nodes, snapshot);
    if (self === null || parent === null) continue;
    if (Math.abs(self - parent) < 0.025) misses += 1;
  }
  return misses;
}

function surfaceL(color: string): number | null {
  const parsed = parseCssColor(color);
  if (!parsed || parsed.a < 0.2) return null;
  return rgbToOklch(parsed.r, parsed.g, parsed.b).l;
}

function parentSurfaceL(node: ExtractedNode, nodes: ExtractedNode[], snapshot: PageSnapshot): number | null {
  if (node.parentSelector) {
    const parent = nodes.find((candidate) => candidate.selector === node.parentSelector);
    if (parent) return surfaceL(parent.effectiveBackground) ?? surfaceL(parent.backgroundColor);
  }
  const canvas = nodes.find((candidate) => candidate.tag === "body" || candidate.tag === "main");
  if (canvas) return surfaceL(canvas.effectiveBackground);
  return snapshot.nodes[0] ? surfaceL(snapshot.nodes[0].effectiveBackground) : 1;
}

function measureIconAlign(nodes: ExtractedNode[]): { misses: number; samples: number } {
  const hosts = nodes.filter(
    (node) =>
      (node.interactive || node.tag === "li" || node.inNav) &&
      node.bbox.width >= 48 &&
      node.bbox.height >= 20 &&
      node.bbox.height <= 72,
  );
  const icons = nodes.filter((node) => (node.tag === "svg" || node.tag === "img") && node.bbox.width <= 48 && node.bbox.height <= 48);
  let samples = 0;
  let misses = 0;
  for (const host of hosts) {
    const iconNode = icons.find((candidate) => candidate.selector !== host.selector && containsBox(host.bbox, candidate.bbox));
    const icon = iconNode?.bbox ?? host.iconBox;
    if (!icon) continue;
    const text = nodes.find(
      (candidate) =>
        candidate.selector !== host.selector &&
        containsBox(host.bbox, candidate.bbox) &&
        candidate.hasDirectText &&
        candidate.tag !== "svg" &&
        candidate.tag !== "img",
    );
    const textBox = text?.bbox ?? host.bbox;
    samples += 1;
    const iconMid = icon.y + icon.height / 2;
    const textMid = textBox.y + textBox.height / 2;
    if (Math.abs(iconMid - textMid) > 3) misses += 1;
  }
  return { misses, samples };
}

function measureThumbZone(snapshot: PageSnapshot, nodes: ExtractedNode[]): { risk: boolean; selector: string | null } {
  if (snapshot.viewport.width > 430) return { risk: false, selector: null };
  const rtl = (snapshot.dir ?? "ltr") === "rtl";
  const ctas = nodes
    .filter((node) => node.interactive && !node.disabled && !node.inlineLink && (node.primaryControl || node.chroma >= 0.3))
    .sort((a, b) => b.chroma * b.bbox.width * b.bbox.height - a.chroma * a.bbox.width * a.bbox.height);
  const primary = ctas[0];
  if (!primary) return { risk: false, selector: null };
  const farX = rtl ? primary.bbox.x < snapshot.viewport.width * 0.28 : primary.bbox.x + primary.bbox.width > snapshot.viewport.width * 0.72;
  const top = primary.bbox.y < snapshot.viewport.height * 0.28;
  const bottomBar = nodes.some(
    (node) =>
      node.interactive &&
      (node.position === "fixed" || node.position === "sticky") &&
      node.bbox.y + node.bbox.height >= snapshot.viewport.height - 88,
  );
  return { risk: farX && top && !bottomBar, selector: primary.selector };
}

function measureEllipsis(nodes: ExtractedNode[]): number {
  let cliffs = 0;
  for (const node of nodes) {
    if ((node.textOverflow || "") !== "ellipsis" && !node.clippedText) continue;
    if (!node.hasDirectText && !node.heading) continue;
    const hidden = Math.max(0, (node.scrollWidth ?? node.bbox.width) - (node.clientWidth ?? node.bbox.width));
    const ratio = hidden / Math.max(1, node.scrollWidth ?? node.bbox.width);
    if (ratio <= 0.2) continue;
    const parent = node.parentSelector ? nodes.find((candidate) => candidate.selector === node.parentSelector) : null;
    const unused = parent ? parent.bbox.width - node.bbox.width - (parent.paddingLeft ?? 0) - (parent.paddingRight ?? 0) : 0;
    if (unused >= 48) cliffs += 1;
  }
  return cliffs;
}
