import type { Page } from "playwright";
import type { AuditDraft } from "./scheme.js";

export async function installClsObserver(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const state = { value: 0, shifts: [] as Array<{ selector: string; value: number }> };
    (window as unknown as { __eyelineCLS?: typeof state }).__eyelineCLS = state;
    const selectorOf = (node: Node | null): string => {
      let current: Element | null = node instanceof Element ? node : node?.parentElement ?? null;
      while (current) {
        if (current.id) return `#${CSS.escape(current.id)}`;
        const testId = current.getAttribute("data-testid");
        if (testId) return `[data-testid="${testId.replace(/"/g, '\\"')}"]`;
        current = current.parentElement;
      }
      if (node instanceof Element) {
        const cls = Array.from(node.classList)
          .slice(0, 2)
          .map((name) => `.${CSS.escape(name)}`)
          .join("");
        return `${node.tagName.toLowerCase()}${cls}`;
      }
      return "unknown";
    };
    try {
      const observer = new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          const shift = entry as PerformanceEntry & {
            value?: number;
            hadRecentInput?: boolean;
            sources?: Array<{ node?: Node | null }>;
          };
          if (shift.hadRecentInput) continue;
          const value = shift.value ?? 0;
          state.value += value;
          const source = shift.sources?.find((item) => item.node)?.node ?? null;
          state.shifts.push({ selector: selectorOf(source), value: Number(value.toFixed(4)) });
        }
      });
      observer.observe({ type: "layout-shift", buffered: true });
    } catch {
      // Layout Instability API is unavailable in this browser.
    }
  });
}

export async function auditReducedMotion(page: Page): Promise<AuditDraft[]> {
  return page.evaluate(() => {
    const findings: AuditDraft[] = [];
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
    const parseTime = (value: string): number => {
      const parts = value.split(",").map((part) => part.trim());
      return Math.max(
        0,
        ...parts.map((part) => (part.endsWith("ms") ? Number.parseFloat(part) : Number.parseFloat(part) * 1000) || 0),
      );
    };

    const animated = Array.from(document.querySelectorAll<HTMLElement>("body *")).slice(0, 400);
    for (const el of animated) {
      const style = getComputedStyle(el);
      if (style.animationName === "none" || style.display === "none" || style.visibility === "hidden") continue;
      if (style.animationPlayState.split(",").every((part) => part.trim() === "paused")) continue;
      const duration = parseTime(style.animationDuration);
      const infinite = style.animationIterationCount.split(",").some((part) => part.trim() === "infinite");
      if (!infinite && duration <= 500) continue;
      const rect = el.getBoundingClientRect();
      if (rect.width < 4 || rect.height < 4) continue;
      findings.push({
        selector: selectorOf(el),
        bbox: boxOf(el),
        principle_id: "motion.reduced-animation",
        severity: infinite ? "major" : "minor",
        evidence: infinite
          ? `${selectorOf(el)} keeps an infinite CSS animation under prefers-reduced-motion: reduce.`
          : `${selectorOf(el)} keeps a ${Math.round(duration)}ms CSS animation under prefers-reduced-motion: reduce.`,
      });
    }

    const videos = Array.from(document.querySelectorAll("video"));
    for (const video of videos) {
      if (!video.autoplay && !video.hasAttribute("autoplay")) continue;
      const rect = video.getBoundingClientRect();
      if (rect.width < 8 || rect.height < 8) continue;
      if (video.paused && video.ended) continue;
      findings.push({
        selector: selectorOf(video),
        bbox: boxOf(video),
        principle_id: "motion.autoplay-video",
        severity: "major",
        evidence: `${selectorOf(video)} autoplays under prefers-reduced-motion: reduce.`,
      });
    }

    const seen = new Set<string>();
    return findings
      .filter((finding) => {
        const key = `${finding.principle_id}|${finding.selector}`;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      })
      .slice(0, 10);
  });
}

export function clsFindingSeverity(value: number): "critical" | "major" | null {
  if (value >= 0.25) return "critical";
  if (value >= 0.1) return "major";
  return null;
}

export async function auditCls(page: Page): Promise<AuditDraft[]> {
  const snapshot = await page.evaluate(() => {
    const state = (window as unknown as { __eyelineCLS?: { value: number; shifts: Array<{ selector: string; value: number }> } }).__eyelineCLS;
    return state ?? { value: 0, shifts: [] };
  });
  const severity = clsFindingSeverity(snapshot.value);
  if (!severity) return [];
  const top = [...snapshot.shifts].sort((a, b) => b.value - a.value)[0];
  const selector = top?.selector && top.selector !== "unknown" ? top.selector : "body";
  const bbox = await page.evaluate((sel) => {
    const el = sel.startsWith("#") || sel.startsWith("[") ? document.querySelector(sel) : document.querySelector(sel);
    const target = el ?? document.body;
    if (!target) return null;
    const rect = target.getBoundingClientRect();
    return {
      x: Number(rect.x.toFixed(1)),
      y: Number(rect.y.toFixed(1)),
      width: Number(rect.width.toFixed(1)),
      height: Number(rect.height.toFixed(1)),
    };
  }, selector);
  return [
    {
      selector,
      bbox,
      principle_id: "layout.cls",
      severity,
      evidence: `Cumulative Layout Shift ${snapshot.value.toFixed(3)} during initial settle; largest shift from ${selector}${top ? ` (${top.value.toFixed(3)})` : ""}.`,
    },
  ];
}
