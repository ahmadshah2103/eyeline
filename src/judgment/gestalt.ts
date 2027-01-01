import { containsBox } from "../analysis/geometry.js";
import type { ExtractedNode, PageSnapshot } from "../types.js";
import { boxGap, nearestNeighborMean, unionBox, visibleBorder, visibleShadow } from "./geometry.js";
import { mean, round4 } from "./math.js";
import type { GestaltGroup, GestaltInvariant } from "./types.js";

export function computeGestalt(snapshot: PageSnapshot): GestaltInvariant {
  const visible = snapshot.nodes.filter((node) => isVisible(node, snapshot));
  const groups = [...formPairs(visible), ...navGroups(visible), ...cardGroups(visible)];
  const usable = groups.filter((group) => group.memberCount >= 2);
  const intraValues = usable.map((group) => group.intra).filter((value) => value > 0);
  const interValues: number[] = [];
  let bleedingGroups = 0;
  for (let i = 0; i < usable.length; i += 1) {
    let nearest = Infinity;
    for (let j = 0; j < usable.length; j += 1) {
      if (i === j) continue;
      nearest = Math.min(nearest, boxGap(usable[i]!.bbox, usable[j]!.bbox));
    }
    if (!Number.isFinite(nearest)) continue;
    interValues.push(nearest);
    if (nearest > 0 && usable[i]!.intra >= nearest && nearest < 48) bleedingGroups += 1;
  }

  const intraMean = intraValues.length > 0 ? mean(intraValues) : 0;
  const interMean = interValues.length > 0 ? mean(interValues) : intraMean > 0 ? intraMean * 2 : 0;
  const separationRatio = intraMean <= 0 ? (interMean > 0 ? 99 : 1) : interMean / intraMean;
  const silhouette = intraMean + interMean <= 0 ? 0 : (interMean - intraMean) / Math.max(interMean, intraMean, 1);
  const detachedLabels = countDetachedLabels(visible);

  return {
    groups: usable.slice(0, 16),
    intraMean: round4(intraMean),
    interMean: round4(interMean),
    separationRatio: round4(separationRatio),
    silhouette: round4(silhouette),
    detachedLabels,
    bleedingGroups,
    sampleCount: usable.length,
  };
}

function isVisible(node: ExtractedNode, snapshot: PageSnapshot): boolean {
  if (node.visuallyHidden || node.occluded || node.decorative || node.paintBuried) return false;
  if (node.bbox.y > snapshot.viewport.height + 8) return false;
  return node.bbox.width >= 8 && node.bbox.height >= 8;
}

function formPairs(nodes: ExtractedNode[]): GestaltGroup[] {
  const labels = nodes.filter((node) => node.tag === "label");
  const fields = nodes.filter((node) => ["input", "select", "textarea"].includes(node.tag));
  const groups: GestaltGroup[] = [];
  for (const label of labels) {
    let best: ExtractedNode | null = null;
    let bestGap = Infinity;
    for (const field of fields) {
      const gap = boxGap(label.bbox, field.bbox);
      if (gap < bestGap) {
        bestGap = gap;
        best = field;
      }
    }
    if (!best || bestGap > 64) continue;
    groups.push({
      id: `${label.selector}+${best.selector}`,
      kind: "form-pair",
      memberCount: 2,
      intra: bestGap,
      bbox: unionBox([label.bbox, best.bbox]),
    });
  }
  return groups;
}

function navGroups(nodes: ExtractedNode[]): GestaltGroup[] {
  const nav = nodes.filter((node) => node.inNav && node.interactive);
  if (nav.length < 2) return [];
  const clusters: ExtractedNode[][] = [];
  const remaining = [...nav].sort((a, b) => a.bbox.y - b.bbox.y || a.bbox.x - b.bbox.x);
  while (remaining.length > 0) {
    const seed = remaining.shift()!;
    const cluster = [seed];
    let grew = true;
    while (grew) {
      grew = false;
      for (let i = remaining.length - 1; i >= 0; i -= 1) {
        const candidate = remaining[i]!;
        if (cluster.some((member) => boxGap(member.bbox, candidate.bbox) <= 28)) {
          cluster.push(candidate);
          remaining.splice(i, 1);
          grew = true;
        }
      }
    }
    if (cluster.length >= 2) clusters.push(cluster);
  }
  return clusters.map((cluster, index) => ({
    id: `nav-${index}`,
    kind: "nav" as const,
    memberCount: cluster.length,
    intra: nearestNeighborMean(cluster.map((node) => node.bbox)),
    bbox: unionBox(cluster.map((node) => node.bbox)),
  }));
}

function cardGroups(nodes: ExtractedNode[]): GestaltGroup[] {
  const cards = nodes.filter(
    (node) =>
      (visibleBorder(node.borderColor, node.borderTopWidth) || visibleShadow(node.boxShadow)) &&
      node.bbox.width >= 120 &&
      node.bbox.height >= 64 &&
      !node.interactive,
  );
  const groups: GestaltGroup[] = [];
  for (const card of cards.slice(0, 24)) {
    const members = nodes.filter(
      (node) => node.selector !== card.selector && containsBox(card.bbox, node.bbox) && (node.hasDirectText || node.interactive),
    );
    if (members.length < 2) continue;
    groups.push({
      id: card.selector,
      kind: "card",
      memberCount: members.length,
      intra: nearestNeighborMean(members.map((node) => node.bbox)),
      bbox: card.bbox,
    });
  }
  return groups;
}

function countDetachedLabels(nodes: ExtractedNode[]): number {
  const labels = nodes.filter((node) => node.tag === "label");
  const fields = nodes.filter((node) => ["input", "select", "textarea"].includes(node.tag));
  let detached = 0;
  for (const label of labels) {
    let nearestField = Infinity;
    for (const field of fields) nearestField = Math.min(nearestField, boxGap(label.bbox, field.bbox));
    if (!Number.isFinite(nearestField) || nearestField > 96) continue;
    let nearestOther = Infinity;
    for (const other of nodes) {
      if (other.selector === label.selector) continue;
      if (["input", "select", "textarea"].includes(other.tag) && boxGap(label.bbox, other.bbox) === nearestField) continue;
      nearestOther = Math.min(nearestOther, boxGap(label.bbox, other.bbox));
    }
    if (nearestField >= 28 && nearestField >= nearestOther) detached += 1;
  }
  return detached;
}
