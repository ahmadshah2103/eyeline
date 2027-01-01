import sharp from "sharp";
import { hueBucket } from "../color/parse.js";
import { analyzeScreenshotPalette } from "../color/palette.js";
import type { PageMetrics, PageSnapshot } from "../types.js";

export async function buildMetrics(
  snapshot: PageSnapshot,
  screenshot: Buffer,
  axeViolationCount: number,
): Promise<PageMetrics> {
  const palette = await analyzeScreenshotPalette(screenshot);
  const whitespaceRatio = await estimateWhitespace(screenshot);
  const viewportArea = Math.max(1, snapshot.viewport.width * snapshot.viewport.height);
  const density = Math.min(1.5, (snapshot.nodes.length * 1800) / viewportArea);
  const uiHues = domUiHues(snapshot);

  return {
    url: snapshot.url,
    title: snapshot.title,
    viewport: snapshot.viewport,
    documentSize: snapshot.documentSize,
    horizontalOverflowPx: snapshot.horizontalOverflowPx,
    whitespaceRatio: Number(whitespaceRatio.toFixed(3)),
    density: Number(density.toFixed(3)),
    visibleNodeCount: snapshot.nodes.length,
    interactiveCount: snapshot.nodes.filter((node) => node.interactive).length,
    headerActionCount: snapshot.headerActionCount,
    distinctSaturatedHues: uiHues.length,
    saturatedHueBuckets: uiHues,
    colorEntropy: palette.colorEntropy,
    uniqueColorCount: palette.uniqueColorCount,
    axeViolationCount,
    extractMs: snapshot.extractMs,
    domNodeCount: snapshot.domNodeCount,
    shadowRootCount: snapshot.shadowRootCount,
  };
}

function domUiHues(snapshot: PageSnapshot): number[] {
  const buckets = new Set<number>();
  for (const node of snapshot.nodes) {
    if (node.tag === "img" || node.tag === "video" || node.tag === "canvas") continue;
    if (node.hue === null || node.chroma < 0.38) continue;
    buckets.add(hueBucket(node.hue));
  }
  return [...buckets].sort((a, b) => a - b);
}

async function estimateWhitespace(png: Buffer): Promise<number> {
  const { data, info } = await sharp(png)
    .resize(120, 75, { fit: "fill" })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const counts = new Map<number, number>();
  for (let i = 0; i < data.length; i += 3) {
    const key = ((data[i] ?? 0) << 16) | ((data[i + 1] ?? 0) << 8) | (data[i + 2] ?? 0);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  let modal = 0;
  let modalCount = 0;
  for (const [key, count] of counts) {
    if (count > modalCount) {
      modal = key;
      modalCount = count;
    }
  }
  const mr = (modal >> 16) & 255;
  const mg = (modal >> 8) & 255;
  const mb = modal & 255;
  let quiet = 0;
  const pixels = info.width * info.height;
  for (let i = 0; i < data.length; i += 3) {
    const dr = (data[i] ?? 0) - mr;
    const dg = (data[i + 1] ?? 0) - mg;
    const db = (data[i + 2] ?? 0) - mb;
    if (dr * dr + dg * dg + db * db < 900) quiet += 1;
  }
  return quiet / pixels;
}
