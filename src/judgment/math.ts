export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function round4(value: number): number {
  return Number(value.toFixed(4));
}

export function shannonEntropy(probabilities: number[]): number {
  let entropy = 0;
  for (const p of probabilities) {
    if (p <= 0) continue;
    entropy -= p * Math.log2(p);
  }
  return entropy;
}

export function normalizedEntropy(probabilities: number[]): number {
  if (probabilities.length <= 1) return 0;
  const max = Math.log2(probabilities.length);
  if (max <= 0) return 0;
  return clamp(shannonEntropy(probabilities) / max, 0, 1);
}

export function normalizeWeights(weights: number[]): number[] {
  const total = weights.reduce((sum, weight) => sum + Math.max(0, weight), 0);
  if (total <= 0) return weights.map(() => 0);
  return weights.map((weight) => Math.max(0, weight) / total);
}

export function latticeResidual(value: number, grid: number): number {
  const wrapped = ((value % grid) + grid) % grid;
  return Math.min(wrapped, grid - wrapped);
}

export function mean(values: number[]): number {
  if (values.length === 0) return 0;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

export function clusterCount(values: number[], tolerance: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  let clusters = 1;
  let anchor = sorted[0]!;
  for (let i = 1; i < sorted.length; i += 1) {
    const value = sorted[i]!;
    if (value - anchor > tolerance) {
      clusters += 1;
      anchor = value;
    }
  }
  return clusters;
}

export function kendallInversions<T>(items: T[], compare: (a: T, b: T) => number): number {
  let inversions = 0;
  for (let i = 0; i < items.length; i += 1) {
    for (let j = i + 1; j < items.length; j += 1) {
      if (compare(items[i]!, items[j]!) > 0) inversions += 1;
    }
  }
  return inversions;
}

export function hickHymanBits(choiceCount: number): number {
  return Math.log2(Math.max(0, choiceCount) + 1);
}

export function fittsIndex(distance: number, width: number): number {
  const w = Math.max(1, width);
  const d = Math.max(0, distance);
  return Math.log2(d / w + 1);
}

export function typographicWeight(fontSize: number, fontWeight: number, contrastFactor: number): number {
  return fontSize * fontWeight ** 0.35 * contrastFactor;
}

export function contrastFactor(contrastRatio: number | null): number {
  if (contrastRatio === null || contrastRatio <= 0) return 1;
  return clamp(contrastRatio / 7, 0.25, 1.15);
}
