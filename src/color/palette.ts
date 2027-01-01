import sharp from "sharp";
import { hueBucket, isSaturated, rgbToHsl } from "./parse.js";

export interface PaletteStats {
  uniqueColorCount: number;
  colorEntropy: number;
  distinctSaturatedHues: number;
  saturatedHueBuckets: number[];
}

export async function analyzeScreenshotPalette(png: Buffer): Promise<PaletteStats> {
  const { data, info } = await sharp(png)
    .resize(160, 90, { fit: "fill" })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const counts = new Map<number, number>();
  const hueCounts = new Array<number>(12).fill(0);
  const pixels = info.width * info.height;

  for (let i = 0; i < data.length; i += 3) {
    const r = data[i] ?? 0;
    const g = data[i + 1] ?? 0;
    const b = data[i + 2] ?? 0;
    const qr = r >> 3;
    const qg = g >> 3;
    const qb = b >> 3;
    const key = (qr << 10) | (qg << 5) | qb;
    counts.set(key, (counts.get(key) ?? 0) + 1);

    const color = { r, g, b, a: 1 };
    if (isSaturated(color, 0.42, 0.18, 0.86)) {
      const { h } = rgbToHsl(r, g, b);
      const bucket = hueBucket(h);
      hueCounts[bucket] = (hueCounts[bucket] ?? 0) + 1;
    }
  }

  let entropy = 0;
  for (const count of counts.values()) {
    const p = count / pixels;
    entropy -= p * Math.log2(p);
  }

  const minPixels = Math.max(8, Math.round(pixels * 0.004));
  const saturatedHueBuckets = hueCounts
    .map((count, bucket) => ({ count, bucket }))
    .filter((entry) => entry.count >= minPixels)
    .map((entry) => entry.bucket);

  return {
    uniqueColorCount: counts.size,
    colorEntropy: Number(entropy.toFixed(3)),
    distinctSaturatedHues: saturatedHueBuckets.length,
    saturatedHueBuckets,
  };
}

export function shannonEntropy(counts: number[]): number {
  const total = counts.reduce((sum, n) => sum + n, 0);
  if (total === 0) return 0;
  let entropy = 0;
  for (const count of counts) {
    if (count <= 0) continue;
    const p = count / total;
    entropy -= p * Math.log2(p);
  }
  return entropy;
}
