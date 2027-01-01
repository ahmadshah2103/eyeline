import type { ExtractedNode, PageSnapshot } from "../types.js";
import { contrastFactor, normalizedEntropy, round4, typographicWeight } from "./math.js";
import type { SemanticLevel, TypeLevelSample, TypographyInvariant } from "./types.js";

const LEVEL_RANK: Record<SemanticLevel, number> = {
  H1: 0,
  H2: 1,
  H3: 2,
  body: 3,
  meta: 4,
};

export function computeTypography(snapshot: PageSnapshot): TypographyInvariant {
  const samples = snapshot.nodes
    .filter((node) => isTypeNode(node))
    .map((node) => toSample(node))
    .filter((sample): sample is TypeLevelSample => sample !== null);

  const strongest = new Map<SemanticLevel, TypeLevelSample>();
  for (const sample of samples) {
    const previous = strongest.get(sample.level);
    if (!previous || sample.weight > previous.weight) strongest.set(sample.level, sample);
  }

  const levels = (["H1", "H2", "H3", "body", "meta"] as SemanticLevel[])
    .map((level) => strongest.get(level))
    .filter((sample): sample is TypeLevelSample => Boolean(sample));

  const inversionPairs: TypographyInvariant["inversionPairs"] = [];
  for (let i = 0; i < levels.length; i += 1) {
    for (let j = i + 1; j < levels.length; j += 1) {
      const higher = levels[i]!;
      const lower = levels[j]!;
      if (LEVEL_RANK[higher.level] < LEVEL_RANK[lower.level] && lower.weight > higher.weight * 1.04) {
        inversionPairs.push({
          higher: higher.level,
          lower: lower.level,
          higherWeight: round4(higher.weight),
          lowerWeight: round4(lower.weight),
        });
      }
    }
  }

  const styleKeys = samples.map((sample) => `${Math.round(sample.fontSize)}/${sample.fontWeight}`);
  const counts = new Map<string, number>();
  for (const key of styleKeys) counts.set(key, (counts.get(key) ?? 0) + 1);
  const total = Math.max(1, styleKeys.length);
  const probabilities = [...counts.values()].map((count) => count / total);

  return {
    levels,
    inversions: inversionPairs.length,
    inversionPairs,
    styleCount: counts.size,
    styleEntropy: round4(probabilities.reduce((sum, p) => sum - p * Math.log2(p), 0)),
    styleEntropyNorm: round4(normalizedEntropy(probabilities)),
  };
}

function isTypeNode(node: ExtractedNode): boolean {
  if (node.visuallyHidden || node.paintBuried || node.decorative) return false;
  if (node.heading) return true;
  if (["p", "li", "td", "th", "label", "figcaption", "small", "blockquote"].includes(node.tag)) return node.hasDirectText;
  if (node.tag === "span" && node.hasDirectText && node.fontSize <= 13) return true;
  return false;
}

function toSample(node: ExtractedNode): TypeLevelSample | null {
  const level = semanticLevel(node);
  if (!level) return null;
  const factor = contrastFactor(node.contrastRatio);
  return {
    level,
    selector: node.selector,
    fontSize: node.fontSize,
    fontWeight: node.fontWeight,
    contrastFactor: round4(factor),
    weight: round4(typographicWeight(node.fontSize, node.fontWeight, factor)),
  };
}

export function semanticLevel(node: ExtractedNode): SemanticLevel | null {
  if (node.tag === "h1") return "H1";
  if (node.tag === "h2") return "H2";
  if (node.tag === "h3" || node.tag === "h4" || node.tag === "h5" || node.tag === "h6") return "H3";
  if (node.heading) return "H3";
  if (node.fontSize > 0 && node.fontSize <= 12.5) return "meta";
  if (node.tag === "small" || node.tag === "figcaption" || node.tag === "label") return node.fontSize <= 13 ? "meta" : "body";
  if (node.hasDirectText) return "body";
  return null;
}
