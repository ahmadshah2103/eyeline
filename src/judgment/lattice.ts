import { area } from "../analysis/geometry.js";
import type { ExtractedNode, PageArchetype, PageSnapshot } from "../types.js";
import { clusterCount, latticeResidual, mean, round4 } from "./math.js";
import { expectedRailBudget } from "./thresholds.js";
import type { LatticeInvariant } from "./types.js";

export function computeLattice(snapshot: PageSnapshot, archetype: PageArchetype): LatticeInvariant {
  const blocks = snapshot.nodes.filter((node) => isLatticeBlock(node, snapshot));
  const leftEdges = uniqueRounded(blocks.map((node) => node.bbox.x));
  const gaps = siblingGaps(blocks);
  const samples = [...leftEdges, ...gaps];
  const gridPx = inferGrid(samples);
  const residualL1 = mean(samples.map((value) => latticeResidual(value, gridPx)));
  const residualNorm = gridPx > 0 ? residualL1 / (gridPx / 2) : 0;
  const gapResidualNorm = gaps.length === 0 ? 0 : mean(gaps.map((value) => latticeResidual(value, gridPx))) / (gridPx / 2);
  const railCount = clusterCount(leftEdges, 2);
  const expectedRails = expectedRailBudget(archetype);
  const fragmentation = railCount <= expectedRails ? 0 : (railCount - expectedRails) / Math.max(expectedRails, railCount);

  return {
    gridPx,
    sampleCount: samples.length,
    residualL1: round4(residualL1),
    residualNorm: round4(residualNorm),
    leftEdges: leftEdges.slice(0, 24),
    railCount,
    expectedRails,
    fragmentation: round4(fragmentation),
    gapCount: gaps.length,
    gapResidualNorm: round4(gapResidualNorm),
  };
}

function inferGrid(samples: number[]): 4 | 8 {
  if (samples.length === 0) return 8;
  const residual4 = mean(samples.map((value) => latticeResidual(value, 4)));
  const residual8 = mean(samples.map((value) => latticeResidual(value, 8)));
  if (residual8 <= residual4 + 0.15) return 8;
  return 4;
}

function isLatticeBlock(node: ExtractedNode, snapshot: PageSnapshot): boolean {
  if (node.inlineLink || node.visuallyHidden || node.occluded || node.decorative) return false;
  if (node.bbox.y > snapshot.viewport.height + 8) return false;
  if (node.heading || node.interactive) return area(node.bbox) >= 64;
  if (["section", "article", "main", "form", "li", "tr"].includes(node.tag)) return node.bbox.width >= 80;
  return node.inMain && node.hasDirectText && node.bbox.width >= 120 && node.bbox.height >= 16;
}

function siblingGaps(blocks: ExtractedNode[]): number[] {
  const rows = [...blocks].sort((a, b) => a.bbox.y - b.bbox.y || a.bbox.x - b.bbox.x);
  const gaps: number[] = [];
  for (let i = 1; i < rows.length; i += 1) {
    const prev = rows[i - 1]!;
    const next = rows[i]!;
    const vertical = next.bbox.y - (prev.bbox.y + prev.bbox.height);
    if (vertical >= 0 && vertical <= 96) gaps.push(vertical);
    if (Math.abs(next.bbox.y - prev.bbox.y) <= 6) {
      const horizontal = next.bbox.x - (prev.bbox.x + prev.bbox.width);
      if (horizontal >= 0 && horizontal <= 96) gaps.push(horizontal);
    }
  }
  return gaps;
}

function uniqueRounded(values: number[]): number[] {
  const seen = new Set<number>();
  const unique: number[] = [];
  for (const value of values) {
    const rounded = Math.round(value * 2) / 2;
    if (seen.has(rounded)) continue;
    seen.add(rounded);
    unique.push(rounded);
  }
  return unique;
}
