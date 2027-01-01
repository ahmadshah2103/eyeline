import type { BBox } from "../types.js";

export function boxGap(a: BBox, b: BBox): number {
  const dx = Math.max(0, Math.max(a.x, b.x) - Math.min(a.x + a.width, b.x + b.width));
  const dy = Math.max(0, Math.max(a.y, b.y) - Math.min(a.y + a.height, b.y + b.height));
  if (dx === 0 && dy === 0) return 0;
  if (dx === 0) return dy;
  if (dy === 0) return dx;
  return Math.hypot(dx, dy);
}

export function boxCenter(box: BBox): { x: number; y: number } {
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

export function unionBox(boxes: BBox[]): BBox {
  if (boxes.length === 0) return { x: 0, y: 0, width: 0, height: 0 };
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const box of boxes) {
    minX = Math.min(minX, box.x);
    minY = Math.min(minY, box.y);
    maxX = Math.max(maxX, box.x + box.width);
    maxY = Math.max(maxY, box.y + box.height);
  }
  return { x: minX, y: minY, width: Math.max(0, maxX - minX), height: Math.max(0, maxY - minY) };
}

export function nearestNeighborMean(boxes: BBox[]): number {
  if (boxes.length < 2) return 0;
  let total = 0;
  for (let i = 0; i < boxes.length; i += 1) {
    let nearest = Infinity;
    for (let j = 0; j < boxes.length; j += 1) {
      if (i === j) continue;
      nearest = Math.min(nearest, boxGap(boxes[i]!, boxes[j]!));
    }
    total += Number.isFinite(nearest) ? nearest : 0;
  }
  return total / boxes.length;
}

export function visibleBorder(borderColor: string, borderWidth: number): boolean {
  if (borderWidth < 0.5) return false;
  const value = borderColor.trim().toLowerCase();
  return value !== "transparent" && value !== "rgba(0, 0, 0, 0)" && value !== "rgba(0,0,0,0)";
}

export function visibleShadow(boxShadow: string): boolean {
  return Boolean(boxShadow && boxShadow !== "none");
}
