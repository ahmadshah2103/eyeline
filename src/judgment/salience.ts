import { area } from "../analysis/geometry.js";
import type { ExtractedNode, PageArchetype, PageSnapshot } from "../types.js";
import { isDenseArchetype } from "../context/archetype.js";
import { normalizeWeights, normalizedEntropy, round4, shannonEntropy } from "./math.js";
import type { JudgmentThresholds, SalienceControl, SalienceInvariant } from "./types.js";

export function computeSalience(
  snapshot: PageSnapshot,
  archetype: PageArchetype,
  thresholds: JudgmentThresholds,
): SalienceInvariant {
  const viewportArea = Math.max(1, snapshot.viewport.width * snapshot.viewport.height);
  const candidates = snapshot.nodes.filter((node) => isSalienceControl(node));
  const weights = candidates.map((node) => perceptualWeight(node, viewportArea));
  const probabilities = normalizeWeights(weights);
  const ranked = candidates
    .map((node, index) => ({
      node,
      weight: weights[index] ?? 0,
      probability: probabilities[index] ?? 0,
    }))
    .sort((a, b) => b.probability - a.probability);

  const controls: SalienceControl[] = ranked.map((item) => ({
    selector: item.node.selector,
    name: item.node.name || item.node.text || item.node.tag,
    weight: round4(item.weight),
    probability: round4(item.probability),
    chroma: item.node.chroma,
    inNav: item.node.inNav,
    inHeader: item.node.inHeader,
  }));

  const top = ranked[0]?.probability ?? 0;
  const second = ranked[1]?.probability ?? 0;
  const dominanceMargin = second > 0 ? top / second : top > 0 ? Number.POSITIVE_INFINITY : 1;
  const entropy = shannonEntropy(probabilities);
  const entropyNorm = normalizedEntropy(probabilities);

  const actionPool = ranked.filter((item) => isPrimaryActionCandidate(item.node, archetype));
  const actionWeights = actionPool.map((item) => item.weight);
  const actionProbabilities = normalizeWeights(actionWeights);
  const actionTop = actionProbabilities[0] ?? 0;
  const actionSecond = actionProbabilities[1] ?? 0;
  const actionDominance = actionSecond > 0 ? actionTop / actionSecond : actionTop > 0 ? Number.POSITIVE_INFINITY : 1;
  const tied = actionPool.filter((_, index) => actionTop > 0 && (actionProbabilities[index] ?? 0) >= actionTop / thresholds.dominanceTie);
  const competingTie = !isDenseArchetype(archetype) && tied.length >= 2 && actionDominance < thresholds.dominanceTie;

  return {
    controls: controls.slice(0, 16),
    entropy: round4(entropy),
    entropyNorm: round4(entropyNorm),
    dominanceMargin: Number.isFinite(dominanceMargin) ? round4(dominanceMargin) : 99,
    topProbability: round4(top),
    secondProbability: round4(second),
    competingTie,
    tiedActions: competingTie ? tied.slice(0, 4).map((item) => item.node.name || item.node.text || item.node.selector) : [],
  };
}

export function perceptualWeight(node: ExtractedNode, viewportArea: number): number {
  const areaScore = Math.min(1.8, Math.max(0.18, area(node.bbox) / (viewportArea * 0.008)));
  const contrastScore = node.contrastRatio ? Math.min(1, (node.contrastRatio - 1) / 10) : 0.4;
  const chromaScore = 0.22 + 0.78 * node.chroma;
  const border = node.borderColor && node.borderColor !== "rgba(0, 0, 0, 0)" && node.borderColor !== "transparent" ? 0.12 : 0;
  const elevation = 1 + (node.boxShadow && node.boxShadow !== "none" ? 0.28 : 0) + border + Math.min(0.2, node.zIndex / 30);
  return areaScore * (0.3 + 0.7 * contrastScore) * chromaScore * elevation;
}

function isSalienceControl(node: ExtractedNode): boolean {
  if (!node.interactive || node.disabled || node.occluded || node.visuallyHidden || node.behindModal) return false;
  if (node.inlineLink || node.inFooter || node.decorative) return false;
  if (area(node.bbox) < 80) return false;
  return true;
}

function isPrimaryActionCandidate(node: ExtractedNode, archetype: PageArchetype): boolean {
  if (["input", "select", "textarea"].includes(node.tag)) return false;
  if (node.inNav && archetype !== "landing") return false;
  if (node.chroma < 0.32) return false;
  return node.tag === "button" || node.role === "button" || node.tag === "a";
}
