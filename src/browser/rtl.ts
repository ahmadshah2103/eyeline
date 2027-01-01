import type { Page } from "playwright";
import type { AuditDraft } from "./scheme.js";

const RTL_CHAR = /[\u0590-\u05FF\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/;
const LATIN_CHAR = /[A-Za-z]/;

export function rtlScriptRatio(text: string): number {
  let rtl = 0;
  let latin = 0;
  for (const char of text) {
    if (RTL_CHAR.test(char)) rtl += 1;
    else if (LATIN_CHAR.test(char)) latin += 1;
  }
  const total = rtl + latin;
  return total === 0 ? 0 : rtl / total;
}

export function looksLikeRtlText(text: string): boolean {
  return rtlScriptRatio(text) >= 0.35;
}

export async function detectRtlPage(page: Page): Promise<{ rtl: boolean; reason: string }> {
  return page.evaluate(() => {
    const htmlDir = (document.documentElement.getAttribute("dir") || document.documentElement.dir || "").toLowerCase();
    const bodyDir = (document.body?.getAttribute("dir") || document.body?.dir || "").toLowerCase();
    if (htmlDir === "rtl" || bodyDir === "rtl") return { rtl: true, reason: "dir=rtl" };
    const sample = `${document.title} ${document.body?.innerText ?? ""}`.slice(0, 4000);
    let rtl = 0;
    let latin = 0;
    for (const char of sample) {
      if (/[\u0590-\u05FF\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/.test(char)) rtl += 1;
      else if (/[A-Za-z]/.test(char)) latin += 1;
    }
    const total = rtl + latin;
    if (total >= 24 && rtl / total >= 0.35) return { rtl: true, reason: "dominant Arabic/Hebrew/Urdu script" };
    return { rtl: false, reason: "ltr" };
  });
}

export async function applyRtlSimulation(page: Page): Promise<void> {
  await page.evaluate(() => {
    document.documentElement.setAttribute("dir", "rtl");
    document.documentElement.style.setProperty("direction", "rtl");
    if (document.body) {
      document.body.setAttribute("dir", "rtl");
      document.body.style.setProperty("direction", "rtl");
    }
  });
  await page.waitForTimeout(80);
}

export async function auditRtl(page: Page): Promise<AuditDraft[]> {
  return page.evaluate(() => {
    const findings: AuditDraft[] = [];
    const selectorOf = (el: Element): string => {
      if (el.id) return `#${CSS.escape(el.id)}`;
      const cls = Array.from(el.classList)
        .slice(0, 2)
        .map((name) => `.${CSS.escape(name)}`)
        .join("");
      return `${el.tagName.toLowerCase()}${cls}`;
    };
    const boxOf = (el: Element) => {
      const rect = el.getBoundingClientRect();
      return {
        x: Number(rect.x.toFixed(1)),
        y: Number(rect.y.toFixed(1)),
        width: Number(rect.width.toFixed(1)),
        height: Number(rect.height.toFixed(1)),
      };
    };
    const visible = (el: Element): boolean => {
      const style = getComputedStyle(el);
      const rect = el.getBoundingClientRect();
      return style.display !== "none" && style.visibility !== "hidden" && Number(style.opacity) !== 0 && rect.width >= 4 && rect.height >= 4;
    };
    const visibleRect = (el: Element) => {
      const rect = el.getBoundingClientRect();
      let left = rect.left;
      let right = rect.right;
      let top = rect.top;
      let bottom = rect.bottom;
      let current = el.parentElement;
      while (current) {
        const style = getComputedStyle(current);
        const clipX = /(hidden|clip|scroll|auto)/.test(style.overflowX);
        const clipY = /(hidden|clip|scroll|auto)/.test(style.overflowY);
        if (clipX || clipY) {
          const parent = current.getBoundingClientRect();
          if (clipX) {
            left = Math.max(left, parent.left);
            right = Math.min(right, parent.right);
          }
          if (clipY) {
            top = Math.max(top, parent.top);
            bottom = Math.min(bottom, parent.bottom);
          }
        }
        current = current.parentElement;
      }
      return { left, right, top, bottom, width: right - left, height: bottom - top };
    };
    const isDirectionalToken = (token: string): boolean =>
      /^(icon[-_])?(arrow|chevron|caret)([-_](left|right|up|down|next|prev|back|forward|start|end))?$/.test(token);
    const latinOrUrl = (text: string): boolean => /[A-Za-z0-9]|https?:\/\//.test(text);
    const isMediaControl = (blob: string): boolean =>
      /\b(play|pause|stop|replay|recitation|audio)\b/.test(blob) && !/\b(next|prev|previous|back|forward)\b/.test(blob);
    const rtlOrientedGlyph = (blob: string, role: "next" | "prev" | "generic"): boolean => {
      if (role === "next") return /[←‹«◀]/.test(blob);
      if (role === "prev") return /[→›»▶]/.test(blob);
      return false;
    };
    const navRole = (blob: string): "next" | "prev" | "generic" => {
      if (/\b(next|forward|continue|التالي|آگے)\b/.test(blob)) return "next";
      if (/\b(prev|previous|back|السابقة|پچھلا)\b/.test(blob)) return "prev";
      return "generic";
    };

    const alignTargets = Array.from(document.querySelectorAll<HTMLElement>("body, main, article, h1, h2, h3, p, li, label"))
      .filter(visible)
      .slice(0, 40);
    for (const el of alignTargets) {
      const style = getComputedStyle(el);
      if (style.textAlign !== "left") continue;
      const text = (el.innerText || "").replace(/\s+/g, " ").trim();
      if (text.length < 8) continue;
      let rtl = 0;
      let latin = 0;
      for (const char of text.slice(0, 240)) {
        if (/[\u0590-\u05FF\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF]/.test(char)) rtl += 1;
        else if (/[A-Za-z]/.test(char)) latin += 1;
      }
      if (rtl < 6 || rtl < latin) continue;
      findings.push({
        selector: selectorOf(el),
        bbox: boxOf(el),
        principle_id: "rtl.align-left",
        severity: el.tagName === "BODY" || /^H[1-3]$/.test(el.tagName) ? "major" : "minor",
        evidence: `${selectorOf(el)} keeps hardcoded text-align:left on RTL/Arabic-script copy.`,
      });
    }

    const root = document.documentElement;
    const body = document.body;
    const scrollLeft = root.scrollLeft || body?.scrollLeft || 0;
    const leftOverflow = Math.max(0, -scrollLeft);
    const leakingLeft = Array.from(document.querySelectorAll<HTMLElement>("body *"))
      .filter(visible)
      .filter((el) => {
        const vis = visibleRect(el);
        return vis.left < -2 && vis.right > 8 && vis.width >= 4 && vis.height >= 4 && vis.left > -800;
      })
      .slice(0, 6);
    if (leftOverflow > 2 || leakingLeft.length > 0) {
      const target = leakingLeft[0] ?? root;
      const leakPx = target === root ? leftOverflow : Math.round(-visibleRect(target).left);
      findings.push({
        selector: selectorOf(target),
        bbox: boxOf(target),
        principle_id: "rtl.overflow-left",
        severity: "major",
        evidence:
          leftOverflow > 2
            ? `RTL layout leaks ${Math.round(leftOverflow)}px of horizontal scroll on the left edge (scrollLeft ${scrollLeft}).`
            : `${selectorOf(target)} extends ${leakPx}px past the left viewport edge.`,
      });
    }

    const fields = Array.from(document.querySelectorAll<HTMLElement>("input, textarea, select, button, [role='textbox']"))
      .filter(visible)
      .slice(0, 24);
    for (const el of fields) {
      const style = getComputedStyle(el);
      const padLeft = Number.parseFloat(style.paddingLeft) || 0;
      const padRight = Number.parseFloat(style.paddingRight) || 0;
      const marginLeft = Number.parseFloat(style.marginLeft) || 0;
      const marginRight = Number.parseFloat(style.marginRight) || 0;
      const physicalPad = padLeft >= 16 && padLeft > padRight + 8;
      const physicalMargin = marginLeft >= 12 && marginLeft > marginRight + 8;
      if (!physicalPad && !physicalMargin) continue;
      findings.push({
        selector: selectorOf(el),
        bbox: boxOf(el),
        principle_id: "rtl.physical-spacing",
        severity: "major",
        evidence: physicalPad
          ? `${selectorOf(el)} uses physical padding-left ${Math.round(padLeft)}px vs padding-right ${Math.round(padRight)}px in an RTL layout.`
          : `${selectorOf(el)} uses physical margin-left ${Math.round(marginLeft)}px vs margin-right ${Math.round(marginRight)}px in an RTL layout.`,
      });
    }

    const icons = Array.from(document.querySelectorAll<HTMLElement>("a, button, [role='button']"))
      .filter(visible)
      .slice(0, 30);
    for (const host of icons) {
      const aria = (host.getAttribute("aria-label") ?? "").toLowerCase();
      const label = `${host.textContent ?? ""} ${aria}`.replace(/\s+/g, " ").trim().toLowerCase();
      const tokens = `${host.className} ${host.id} ${aria}`.toLowerCase().split(/[\s/]+/).filter(Boolean);
      const directionalGlyph = /[←→↔⇒⇐➔➜➝➞➟➠➡➢➣➤‹›«»▶◀]/.test(`${host.textContent ?? ""} ${aria}`);
      const directionalChrome = tokens.some(isDirectionalToken) || /\b(arrow|chevron|caret)\b/.test(aria);
      if (!directionalGlyph && !directionalChrome) continue;
      if (isMediaControl(label) && !directionalChrome) continue;
      const icon = host.querySelector("svg, img, [class*='icon'], [class*='arrow'], [class*='chevron']") ?? host;
      const style = getComputedStyle(icon);
      const hostStyle = getComputedStyle(host);
      const transform = `${style.transform} ${hostStyle.transform}`;
      const mirrored = /matrix\(-1|scaleX\(-1\)|scale\(-1/.test(transform) || style.scale === "-1" || hostStyle.scale === "-1";
      if (mirrored) continue;
      const role = navRole(label);
      if (rtlOrientedGlyph(`${host.textContent ?? ""} ${aria}`, role)) continue;
      findings.push({
        selector: selectorOf(host),
        bbox: boxOf(host),
        principle_id: "rtl.unmirrored-icon",
        severity: "minor",
        evidence: `${selectorOf(host)} keeps a directional icon unmirrored in an RTL layout.`,
      });
    }

    const clips = Array.from(document.querySelectorAll<HTMLElement>("a, p, span, h1, h2, h3, li, td, div"))
      .filter(visible)
      .slice(0, 50);
    for (const el of clips) {
      const style = getComputedStyle(el);
      const text = (el.textContent || "").replace(/\s+/g, " ").trim();
      if (text.length < 8 || !latinOrUrl(text)) continue;
      const clipped =
        (el.scrollWidth > el.clientWidth + 2 && (style.overflowX === "hidden" || style.overflowX === "clip" || style.textOverflow === "ellipsis")) ||
        (style.whiteSpace === "nowrap" && el.scrollWidth > el.clientWidth + 2);
      if (!clipped) continue;
      const direction = style.direction || getComputedStyle(document.documentElement).direction;
      if (direction !== "rtl") continue;
      findings.push({
        selector: selectorOf(el),
        bbox: boxOf(el),
        principle_id: "rtl.bidi-clip",
        severity: "major",
        evidence: `${selectorOf(el)} clips mixed Latin/URL text inside an RTL container (${Math.round(el.scrollWidth - el.clientWidth)}px overflow).`,
      });
    }

    const mixedBlocks = Array.from(document.querySelectorAll<HTMLElement>("p, h1, h2, h3, li, td, figcaption, blockquote"))
      .filter(visible)
      .slice(0, 40);
    for (const el of mixedBlocks) {
      const text = (el.innerText || "").replace(/\s+/g, " ").trim();
      if (text.length < 12) continue;
      let rtl = 0;
      for (const char of text.slice(0, 280)) {
        if (/[\u0590-\u05FF\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF]/.test(char)) rtl += 1;
      }
      if (rtl < 6) continue;
      const hasUrl = /https?:\/\/[^\s]+/.test(text);
      const hasLatinRun = /[A-Za-z]{4,}/.test(text);
      if (!hasUrl && !hasLatinRun) continue;
      const isolated = Boolean(
        el.matches("bdi, [dir='ltr'], [dir='auto']") || el.querySelector("bdi, [dir='ltr'], [dir='auto']"),
      );
      if (isolated) continue;
      findings.push({
        selector: selectorOf(el),
        bbox: boxOf(el),
        principle_id: "rtl.bidi-mix",
        severity: "major",
        evidence: `${selectorOf(el)} mixes Arabic/Urdu copy with a Latin URL or phrase and does not isolate the Latin run.`,
      });
    }

    const seen = new Set<string>();
    return findings
      .filter((finding) => {
        const key = `${finding.principle_id}|${finding.selector}|${finding.evidence}`;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      })
      .slice(0, 16);
  });
}
