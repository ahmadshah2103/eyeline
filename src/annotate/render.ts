import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { toVisualSeverity, type Finding, type Mark, type Severity } from "../types.js";

const COLORS = {
  critical: "#d92d20",
  warning: "#dc6803",
  info: "#1570ef",
};

export async function writeAnnotations(input: {
  screenshot: Buffer;
  marks: Mark[];
  findings: Finding[];
  outDir: string;
}): Promise<{ screenshotPath: string; somPath: string; annotatedPath: string }> {
  await mkdir(input.outDir, { recursive: true });
  const screenshotPath = path.join(input.outDir, "screenshot.png");
  const somPath = path.join(input.outDir, "som.png");
  const annotatedPath = path.join(input.outDir, "annotated.png");
  await writeFile(screenshotPath, input.screenshot);

  const meta = await sharp(input.screenshot).metadata();
  const width = meta.width ?? 1280;
  const height = meta.height ?? 800;

  const som = await sharp(input.screenshot)
    .composite([{ input: Buffer.from(somSvg(width, height, input.marks)), top: 0, left: 0 }])
    .png()
    .toBuffer();
  await writeFile(somPath, som);

  const legendHeight = 72;
  const annotatedBody = await sharp(input.screenshot)
    .composite([{ input: Buffer.from(annotatedSvg(width, height, input.marks, input.findings)), top: 0, left: 0 }])
    .png()
    .toBuffer();
  const annotated = await sharp(annotatedBody)
    .extend({ bottom: legendHeight, background: "#111827" })
    .composite([{ input: Buffer.from(legendSvg(width, legendHeight, input.findings)), top: height, left: 0 }])
    .png()
    .toBuffer();
  await writeFile(annotatedPath, annotated);

  return { screenshotPath, somPath, annotatedPath };
}

function somSvg(width: number, height: number, marks: Mark[]): string {
  const badges = marks
    .map((mark) => {
      const box = insetBox(mark.bbox, width, height);
      const badge = badgePosition(box, width, height, 28, 16);
      return `<g>
        <rect x="${box.x}" y="${box.y}" width="${box.width}" height="${box.height}" fill="none" stroke="#2563eb" stroke-width="1.5" />
        <rect x="${badge.x}" y="${badge.y}" width="28" height="16" rx="3" fill="#1d4ed8" />
        <text x="${badge.x + 14}" y="${badge.y + 12}" text-anchor="middle" font-size="10" font-family="ui-sans-serif, system-ui, sans-serif" fill="#fff">#${mark.mark_id}</text>
      </g>`;
    })
    .join("");
  return svg(width, height, badges);
}

function annotatedSvg(width: number, height: number, marks: Mark[], findings: Finding[]): string {
  const overlayFindings = collapseFindings(findings).filter((finding) => Boolean(finding.bbox));
  let pageLevelIndex = 0;
  const boxes = overlayFindings
    .map((finding) => {
      const box = insetBox(finding.bbox!, width, height);
      const visual = toVisualSeverity(finding.severity);
      const color = COLORS[visual];
      const label = finding.mark_id ? `[#${finding.mark_id}] ${finding.principle_id}` : finding.principle_id;
      const labelWidth = Math.min(width - 8, 10 + label.length * 6.1);
      const coverage = (finding.bbox!.width * finding.bbox!.height) / (width * height);
      if (coverage >= 0.85) {
        const y = 8 + pageLevelIndex * 20;
        pageLevelIndex += 1;
        return `<g>
        <rect x="8" y="${y}" width="${labelWidth}" height="16" rx="3" fill="${color}" />
        <text x="12" y="${y + 12}" font-size="10" font-family="ui-sans-serif, system-ui, sans-serif" fill="#fff">${escapeXml(label)}</text>
      </g>`;
      }
      const badge = badgePosition(box, width, height, labelWidth, 16);
      return `<g>
        <rect x="${box.x}" y="${box.y}" width="${box.width}" height="${box.height}" fill="${color}22" stroke="${color}" stroke-width="2" />
        <rect x="${badge.x}" y="${badge.y}" width="${labelWidth}" height="16" rx="3" fill="${color}" />
        <text x="${badge.x + 4}" y="${badge.y + 12}" font-size="10" font-family="ui-sans-serif, system-ui, sans-serif" fill="#fff">${escapeXml(label)}</text>
      </g>`;
    })
    .join("");
  const badges = marks
    .map((mark) => {
      const box = insetBox(mark.bbox, width, height);
      const badge = badgePosition(
        { ...box, x: box.x + Math.max(0, box.width - 26) },
        width,
        height,
        26,
        14,
      );
      return `<g>
        <rect x="${badge.x}" y="${badge.y}" width="26" height="14" rx="3" fill="#111827" />
        <text x="${badge.x + 13}" y="${badge.y + 11}" text-anchor="middle" font-size="9" font-family="ui-sans-serif, system-ui, sans-serif" fill="#fff">#${mark.mark_id}</text>
      </g>`;
    })
    .join("");
  return svg(width, height, `${boxes}${badges}`);
}

function collapseFindings(findings: Finding[]): Finding[] {
  const rank: Record<Severity, number> = { critical: 3, major: 2, minor: 1 };
  const byKey = new Map<string, Finding>();
  for (const finding of findings) {
    const key = `${finding.selector ?? finding.principle_id}|${finding.principle_id}`;
    const existing = byKey.get(key);
    if (!existing || rank[finding.severity] > rank[existing.severity]) {
      byKey.set(key, finding);
    }
  }
  return [...byKey.values()];
}

function legendSvg(width: number, height: number, findings: Finding[]): string {
  const counts = {
    critical: findings.filter((finding) => finding.severity === "critical").length,
    warning: findings.filter((finding) => finding.severity === "major").length,
    info: findings.filter((finding) => finding.severity === "minor").length,
  };
  return svg(
    width,
    height,
    `<rect width="${width}" height="${height}" fill="#111827" />
     <text x="16" y="28" font-size="14" font-family="ui-sans-serif, system-ui, sans-serif" fill="#f9fafb">eyeline findings</text>
     <circle cx="20" cy="50" r="6" fill="${COLORS.critical}" /><text x="32" y="54" font-size="12" fill="#f9fafb">critical ${counts.critical}</text>
     <circle cx="130" cy="50" r="6" fill="${COLORS.warning}" /><text x="142" y="54" font-size="12" fill="#f9fafb">warning ${counts.warning}</text>
     <circle cx="240" cy="50" r="6" fill="${COLORS.info}" /><text x="252" y="54" font-size="12" fill="#f9fafb">info ${counts.info}</text>
     <text x="${Math.max(360, width - 280)}" y="54" font-size="12" fill="#d1d5db">[#id] = DOM Set-of-Mark</text>`,
  );
}

function insetBox(box: { x: number; y: number; width: number; height: number }, width: number, height: number) {
  const x = clamp(box.x, 0, width - 2);
  const y = clamp(box.y, 0, height - 2);
  return {
    x,
    y,
    width: clamp(box.width, 2, width - x),
    height: clamp(box.height, 2, height - y),
  };
}

function badgePosition(
  box: { x: number; y: number; width: number; height: number },
  width: number,
  height: number,
  badgeWidth: number,
  badgeHeight: number,
) {
  const above = box.y - badgeHeight - 1;
  const y = above >= 0 ? above : clamp(box.y, 0, height - badgeHeight);
  const x = clamp(box.x, 0, width - badgeWidth);
  return { x, y };
}

function svg(width: number, height: number, body: string): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">${body}</svg>`;
}

function escapeXml(value: string): string {
  return value.replace(/[<>&'"]/g, (char) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", "'": "&apos;", '"': "&quot;" })[char] ?? char);
}

function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}
