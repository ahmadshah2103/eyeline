import type { Page } from "playwright";
import type { BBox, Severity } from "../types.js";

export interface AuditDraft {
  selector: string | null;
  bbox: BBox | null;
  principle_id: string;
  severity: Severity;
  evidence: string;
}

export async function auditDarkScheme(page: Page): Promise<AuditDraft[]> {
  return page.evaluate(() => {
    const findings: Array<{
      selector: string | null;
      bbox: { x: number; y: number; width: number; height: number } | null;
      principle_id: string;
      severity: "critical" | "major" | "minor";
      evidence: string;
    }> = [];

    const parse = (input: string): { r: number; g: number; b: number; a: number } | null => {
      const value = input.trim().toLowerCase();
      if (!value || value === "transparent" || value === "rgba(0, 0, 0, 0)") return { r: 0, g: 0, b: 0, a: 0 };
      const rgb = value.match(/rgba?\(\s*([-\d.]+)\s*[, ]\s*([-\d.]+)\s*[, ]\s*([-\d.]+)(?:\s*[,/]\s*([-\d.]+%?))?\s*\)/);
      if (!rgb) return null;
      const alphaRaw = rgb[4];
      const a = alphaRaw === undefined ? 1 : alphaRaw.endsWith("%") ? Number(alphaRaw.slice(0, -1)) / 100 : Number(alphaRaw);
      return { r: Number(rgb[1]), g: Number(rgb[2]), b: Number(rgb[3]), a };
    };
    const luminance = (c: { r: number; g: number; b: number }) => {
      const lin = (v: number) => {
        const s = v / 255;
        return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
      };
      return 0.2126 * lin(c.r) + 0.7152 * lin(c.g) + 0.0722 * lin(c.b);
    };
    const contrast = (a: { r: number; g: number; b: number }, b: { r: number; g: number; b: number }) => {
      const l1 = luminance(a);
      const l2 = luminance(b);
      return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
    };
    const selectorOf = (el: Element): string => (el.id ? `#${CSS.escape(el.id)}` : el.tagName.toLowerCase());
    const boxOf = (el: Element) => {
      const rect = el.getBoundingClientRect();
      return {
        x: Number(rect.x.toFixed(1)),
        y: Number(rect.y.toFixed(1)),
        width: Number(rect.width.toFixed(1)),
        height: Number(rect.height.toFixed(1)),
      };
    };
    const bgOf = (el: Element): { r: number; g: number; b: number; a: number } => {
      let current: Element | null = el;
      while (current) {
        const color = parse(getComputedStyle(current).backgroundColor);
        if (color && color.a >= 0.6) return color;
        current = current.parentElement;
      }
      return { r: 255, g: 255, b: 255, a: 1 };
    };

    const pageBg = bgOf(document.body ?? document.documentElement);
    const pageLum = luminance(pageBg);
    if (pageLum > 0.45) {
      findings.push({
        selector: "body",
        bbox: boxOf(document.body ?? document.documentElement),
        principle_id: "scheme.no-dark-adapt",
        severity: "major",
        evidence: `prefers-color-scheme is dark, but the page background stays light (luminance ${pageLum.toFixed(2)}).`,
      });
    }

    const surfaces = Array.from(document.querySelectorAll<HTMLElement>("input, textarea, select, [class*='card'], article, section, form, dialog"))
      .filter((el) => {
        const rect = el.getBoundingClientRect();
        const style = getComputedStyle(el);
        return rect.width >= 48 && rect.height >= 24 && style.display !== "none" && style.visibility !== "hidden";
      })
      .slice(0, 40);

    for (const el of surfaces) {
      const style = getComputedStyle(el);
      const bg = parse(style.backgroundColor);
      if (!bg || bg.a < 0.6) continue;
      const bgLum = luminance(bg);
      if (bgLum < 0.82) continue;
      const fg = parse(style.color) ?? { r: 0, g: 0, b: 0, a: 1 };
      const ratio = contrast(fg, bg);
      const tag = el.tagName.toLowerCase();
      const isField = tag === "input" || tag === "textarea" || tag === "select";
      if (pageLum <= 0.45 && (ratio < 3 || (isField && luminance(fg) > 0.7))) {
        findings.push({
          selector: selectorOf(el),
          bbox: boxOf(el),
          principle_id: "scheme.light-surface",
          severity: ratio < 2 ? "critical" : "major",
          evidence: `${selectorOf(el)} keeps a hardcoded light surface in dark mode with ${ratio.toFixed(2)}:1 text contrast.`,
        });
      }
    }

    const images = Array.from(document.querySelectorAll("img, svg")).slice(0, 24);
    for (const el of images) {
      const rect = el.getBoundingClientRect();
      if (rect.width < 16 || rect.height < 16 || rect.width > 280 || rect.height > 120) continue;
      const parentBg = bgOf(el.parentElement ?? el);
      if (luminance(parentBg) > 0.35) continue;
      let markLum: number | null = null;
      if (el instanceof HTMLImageElement && el.complete && el.naturalWidth > 0) {
        try {
          const canvas = document.createElement("canvas");
          canvas.width = 16;
          canvas.height = 16;
          const ctx = canvas.getContext("2d", { willReadFrequently: true });
          if (ctx) {
            ctx.drawImage(el, 0, 0, 16, 16);
            const data = ctx.getImageData(0, 0, 16, 16).data;
            let sum = 0;
            let count = 0;
            for (let i = 0; i < data.length; i += 4) {
              if ((data[i + 3] ?? 0) < 24) continue;
              sum += luminance({ r: data[i] ?? 0, g: data[i + 1] ?? 0, b: data[i + 2] ?? 0 });
              count += 1;
            }
            if (count > 0) markLum = sum / count;
          }
        } catch {
          markLum = null;
        }
      } else if (el instanceof SVGElement) {
        const painted = el.querySelector("path, rect, circle, polygon, ellipse, line, polyline") ?? el;
        const fill = parse(getComputedStyle(painted).fill) ?? parse(getComputedStyle(painted).color) ?? parse(getComputedStyle(el).color);
        if (fill && fill.a > 0.4) markLum = luminance(fill);
      }
      if (markLum !== null && markLum < 0.18) {
        findings.push({
          selector: selectorOf(el),
          bbox: boxOf(el),
          principle_id: "scheme.dark-logo",
          severity: "major",
          evidence: `${selectorOf(el)} is a dark mark (luminance ${markLum.toFixed(2)}) on a dark surface and is likely to disappear.`,
        });
      }
    }

    return findings.slice(0, 10);
  });
}

export function darkOnlyContrastFindings(
  light: Array<{ principle_id: string; selector: string | null; evidence: string }>,
  dark: Array<{ principle_id: string; selector: string | null; evidence: string; bbox: BBox | null }>,
): AuditDraft[] {
  const lightKeys = new Set(
    light.filter((finding) => finding.principle_id === "a11y.contrast.aa").map((finding) => finding.selector ?? finding.evidence),
  );
  return dark
    .filter((finding) => finding.principle_id === "a11y.contrast.aa")
    .filter((finding) => !lightKeys.has(finding.selector ?? finding.evidence))
    .slice(0, 8)
    .map((finding) => ({
      selector: finding.selector,
      bbox: finding.bbox,
      principle_id: "scheme.contrast-regression",
      severity: "major" as const,
      evidence: `Dark mode introduces a contrast failure that is absent in light mode: ${finding.evidence}`,
    }));
}
