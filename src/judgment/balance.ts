import { area } from "../analysis/geometry.js";
import type { PageArchetype, PageSnapshot } from "../types.js";
import { perceptualWeight } from "./salience.js";
import { mean, round4 } from "./math.js";
import type { BalanceInvariant } from "./types.js";

export function computeBalance(snapshot: PageSnapshot, archetype: PageArchetype): BalanceInvariant {
  const viewportArea = Math.max(1, snapshot.viewport.width * snapshot.viewport.height);
  const samples = snapshot.nodes.filter((node) => {
    if (node.visuallyHidden || node.occluded || node.decorative || node.inFooter) return false;
    if (node.bbox.y > snapshot.viewport.height) return false;
    return area(node.bbox) >= 48 && (node.hasDirectText || node.interactive || node.heading);
  });

  let mass = 0;
  let mx = 0;
  let my = 0;
  const quadrants: [number, number, number, number] = [0, 0, 0, 0];
  for (const node of samples) {
    const weight = perceptualWeight(node, viewportArea) * Math.min(2.4, area(node.bbox) / 2400);
    const cx = (node.bbox.x + node.bbox.width / 2) / snapshot.viewport.width;
    const cy = (node.bbox.y + node.bbox.height / 2) / snapshot.viewport.height;
    mass += weight;
    mx += weight * cx;
    my += weight * cy;
    const qi = (cx >= 0.5 ? 1 : 0) + (cy >= 0.5 ? 2 : 0);
    quadrants[qi] = (quadrants[qi] ?? 0) + weight;
  }

  const comX = mass > 0 ? mx / mass : 0.5;
  const comY = mass > 0 ? my / mass : 0.5;
  const expected = expectedCenter(snapshot, archetype);
  const offset = Math.hypot(comX - expected.x, comY - expected.y);
  const shares = quadrants.map((value) => (mass > 0 ? value / mass : 0.25)) as [number, number, number, number];
  const avg = mean(shares);
  const quadrantVariance = mean(shares.map((value) => (value - avg) ** 2));
  const left = shares[0] + shares[2];
  const right = shares[1] + shares[3];
  const top = shares[0] + shares[1];
  const bottom = shares[2] + shares[3];
  const deadVoid = samples.length >= 6 && Math.min(left, right, top, bottom) < 0.08;

  return {
    comX: round4(comX),
    comY: round4(comY),
    expectedX: round4(expected.x),
    expectedY: round4(expected.y),
    offset: round4(offset),
    quadrantWeights: shares.map((value) => round4(value)) as [number, number, number, number],
    quadrantVariance: round4(quadrantVariance),
    deadVoid,
    dir: snapshot.dir ?? "ltr",
    sampleCount: samples.length,
  };
}

function expectedCenter(snapshot: PageSnapshot, archetype: PageArchetype): { x: number; y: number } {
  const rtl = (snapshot.dir ?? "ltr") === "rtl";
  const sidebar = snapshot.regions.some((region) => region.role === "sidebar" || region.role === "nav");
  if (archetype === "app_dashboard" && sidebar) {
    return { x: rtl ? 0.42 : 0.58, y: 0.48 };
  }
  if (archetype === "article_docs" || archetype === "dense_reference") {
    return { x: rtl ? 0.46 : 0.54, y: 0.46 };
  }
  return { x: 0.5, y: 0.44 };
}
