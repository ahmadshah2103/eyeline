import type { ExtractedNode, PageArchetype, PageSnapshot } from "../types.js";
import { mean, round4 } from "./math.js";
import type { MicroTypographyInvariant } from "./types.js";

export function computeMicroTypography(snapshot: PageSnapshot, archetype: PageArchetype): MicroTypographyInvariant {
  const prose = snapshot.nodes.filter((node) => isLongFormProse(node, snapshot));
  const measures = prose.map((node) => measureCh(node));
  const ratios = prose.map((node) => (node.fontSize > 0 ? node.lineHeight / node.fontSize : 1.2));
  const measureMin = archetype === "article_docs" ? 36 : 28;
  const measureMax = archetype === "dense_reference" ? 120 : 108;
  const measureViolations = measures.filter((value) => value > measureMax || (prose.length >= 2 && value < measureMin && value > 0)).length;
  const lineHeightViolations = ratios.filter((value) => value < 1.18 || value > 2.2).length;

  const headings = snapshot.nodes
    .filter((node) => node.heading && !node.visuallyHidden && node.bbox.y <= snapshot.viewport.height)
    .sort((a, b) => a.bbox.y - b.bbox.y);
  let headingBindViolations = 0;
  let headingSampleCount = 0;
  for (const heading of headings) {
    const previous = nearestAbove(snapshot.nodes, heading);
    const next = nearestBelow(snapshot.nodes, heading);
    if (!previous || !next) continue;
    headingSampleCount += 1;
    const gapAbove = Math.max(0, heading.bbox.y - (previous.bbox.y + previous.bbox.height));
    const gapBelow = Math.max(0, next.bbox.y - (heading.bbox.y + heading.bbox.height));
    const marginBind = heading.marginTop + 0.5 < heading.marginBottom && heading.marginBottom - heading.marginTop >= 12;
    if (gapBelow > gapAbove * 1.45 && gapBelow - gapAbove >= 14 && marginBind) headingBindViolations += 1;
  }

  return {
    proseCount: prose.length,
    meanMeasureCh: round4(measures.length ? mean(measures) : 0),
    maxMeasureCh: round4(measures.length ? Math.max(...measures) : 0),
    minMeasureCh: round4(measures.length ? Math.min(...measures) : 0),
    measureViolations,
    meanLineHeightRatio: round4(ratios.length ? mean(ratios) : 0),
    lineHeightViolations,
    headingBindViolations,
    headingSampleCount,
  };
}

function isLongFormProse(node: ExtractedNode, snapshot: PageSnapshot): boolean {
  if (node.tag !== "p" || !node.hasDirectText) return false;
  if (node.inHeader || node.inNav || node.inFooter || node.visuallyHidden) return false;
  if ((node.text || "").trim().length < 90) return false;
  if (node.bbox.width < 180) return false;
  if (node.bbox.y > snapshot.viewport.height) return false;
  return true;
}

export function measureCh(node: ExtractedNode): number {
  const ch = Math.max(4, node.fontSize * 0.5);
  return node.bbox.width / ch;
}

function nearestAbove(nodes: ExtractedNode[], heading: ExtractedNode): ExtractedNode | null {
  let best: ExtractedNode | null = null;
  for (const node of nodes) {
    if (node.selector === heading.selector || node.visuallyHidden) continue;
    if (node.bbox.y + node.bbox.height > heading.bbox.y + 1) continue;
    if (!best || node.bbox.y + node.bbox.height > best.bbox.y + best.bbox.height) best = node;
  }
  return best;
}

function nearestBelow(nodes: ExtractedNode[], heading: ExtractedNode): ExtractedNode | null {
  let best: ExtractedNode | null = null;
  for (const node of nodes) {
    if (node.selector === heading.selector || node.visuallyHidden) continue;
    if (node.bbox.y < heading.bbox.y + heading.bbox.height - 1) continue;
    if (!best || node.bbox.y < best.bbox.y) best = node;
  }
  return best;
}
