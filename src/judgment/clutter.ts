import { containsBox } from "../analysis/geometry.js";
import type { ExtractedNode, PageSnapshot } from "../types.js";
import { visibleBorder, visibleShadow } from "./geometry.js";
import { round4 } from "./math.js";
import type { ClutterInvariant } from "./types.js";

const TILE = 100;

export function computeClutter(snapshot: PageSnapshot): ClutterInvariant {
  const cols = Math.max(1, Math.ceil(snapshot.viewport.width / TILE));
  const rows = Math.max(1, Math.ceil(snapshot.viewport.height / TILE));
  const tiles = new Array<number>(cols * rows).fill(0);
  const visible = snapshot.nodes.filter(
    (node) => !node.visuallyHidden && !node.occluded && node.bbox.y <= snapshot.viewport.height && node.bbox.width >= 24 && node.bbox.height >= 16,
  );

  let borderedCount = 0;
  let dividerCount = 0;
  let badgeCount = 0;
  const bordered: ExtractedNode[] = [];

  for (const node of visible) {
    const border = visibleBorder(node.borderColor, node.borderTopWidth);
    const shadow = visibleShadow(node.boxShadow);
    const divider = node.tag === "hr" || (border && node.bbox.height <= 3 && node.bbox.width >= 40);
    const badge = /(badge|chip|pill|tag)/i.test(`${node.selector} ${node.name}`) && node.bbox.height <= 28;
    if (border || shadow) {
      borderedCount += 1;
      bordered.push(node);
    }
    if (divider) dividerCount += 1;
    if (badge) badgeCount += 1;
    if (!(border || shadow || divider || badge)) continue;
    const perimeter = 2 * (node.bbox.width + node.bbox.height);
    const weight = Math.min(3, perimeter / 240);
    stamp(tiles, cols, rows, node, weight);
  }

  const sorted = [...tiles].sort((a, b) => a - b);
  const p90 = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.9))] ?? 0;
  const meanDensity = tiles.reduce((sum, value) => sum + value, 0) / Math.max(1, tiles.length);
  const maxNesting = nestingDepth(bordered);

  return {
    tileCount: tiles.length,
    meanDensity: round4(meanDensity),
    p90Density: round4(p90),
    maxNesting,
    borderedCount,
    dividerCount,
    badgeCount,
  };

  function stamp(grid: number[], columnCount: number, rowCount: number, node: ExtractedNode, weight: number): void {
    const x0 = Math.max(0, Math.floor(node.bbox.x / TILE));
    const y0 = Math.max(0, Math.floor(node.bbox.y / TILE));
    const x1 = Math.min(columnCount - 1, Math.floor((node.bbox.x + node.bbox.width) / TILE));
    const y1 = Math.min(rowCount - 1, Math.floor((node.bbox.y + Math.min(node.bbox.height, snapshot.viewport.height)) / TILE));
    for (let y = y0; y <= y1; y += 1) {
      for (let x = x0; x <= x1; x += 1) {
        const index = y * columnCount + x;
        grid[index] = (grid[index] ?? 0) + weight;
      }
    }
  }
}

function nestingDepth(bordered: ExtractedNode[]): number {
  let maxDepth = 0;
  for (const node of bordered) {
    let depth = 1;
    for (const other of bordered) {
      if (other.selector === node.selector) continue;
      if (containsBox(other.bbox, node.bbox) && other.bbox.width * other.bbox.height > node.bbox.width * node.bbox.height + 8) {
        depth += 1;
      }
    }
    maxDepth = Math.max(maxDepth, depth);
  }
  return maxDepth;
}
