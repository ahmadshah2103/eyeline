import type { BBox } from "../types.js";

export function area(box: BBox): number {
  return Math.max(0, box.width) * Math.max(0, box.height);
}

export function intersects(a: BBox, b: BBox): boolean {
  return a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;
}

export function intersectionArea(a: BBox, b: BBox): number {
  const x = Math.max(0, Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x));
  const y = Math.max(0, Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y));
  return x * y;
}

export function iou(a: BBox, b: BBox): number {
  const inter = intersectionArea(a, b);
  const union = area(a) + area(b) - inter;
  return union <= 0 ? 0 : inter / union;
}

export function centerDistance(box: BBox, viewport: { width: number; height: number }): number {
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  const dx = (cx - viewport.width / 2) / (viewport.width / 2);
  const dy = (cy - viewport.height / 2) / (viewport.height / 2);
  return Math.min(1, Math.hypot(dx, dy) / Math.SQRT2);
}

export function containsBox(outer: BBox, inner: BBox): boolean {
  return (
    inner.x >= outer.x - 1 &&
    inner.y >= outer.y - 1 &&
    inner.x + inner.width <= outer.x + outer.width + 1 &&
    inner.y + inner.height <= outer.y + outer.height + 1
  );
}
