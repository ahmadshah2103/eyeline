import type { Page } from "playwright";
import type { AuditDraft } from "./scheme.js";

const CJK = /[\u3040-\u30ff\u3400-\u9fff\uf900-\ufaff\uac00-\ud7af]/;

export async function detectCjkPage(page: Page): Promise<boolean> {
  return page.evaluate(() => {
    const sample = `${document.title} ${document.body?.innerText ?? ""}`.slice(0, 4000);
    let cjk = 0;
    for (const char of sample) {
      if (/[\u3040-\u30ff\u3400-\u9fff\uf900-\ufaff\uac00-\ud7af]/.test(char)) cjk += 1;
    }
    return cjk >= 12;
  });
}

export async function auditCjk(page: Page): Promise<AuditDraft[]> {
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
    const nodes = Array.from(document.querySelectorAll<HTMLElement>("p, h1, h2, h3, li, td, span, a, button, label, div")).slice(0, 80);
    for (const el of nodes) {
      const text = (el.textContent || "").replace(/\s+/g, " ").trim();
      if (text.length < 4) continue;
      let cjk = 0;
      for (const char of text.slice(0, 200)) {
        if (/[\u3040-\u30ff\u3400-\u9fff\uf900-\ufaff\uac00-\ud7af]/.test(char)) cjk += 1;
      }
      if (cjk < 4) continue;
      const style = getComputedStyle(el);
      const rect = el.getBoundingClientRect();
      if (style.display === "none" || style.visibility === "hidden" || rect.width < 8 || rect.height < 8) continue;
      const fontSize = Number.parseFloat(style.fontSize) || 16;
      const lineHeight = style.lineHeight === "normal" ? fontSize * 1.2 : Number.parseFloat(style.lineHeight) || fontSize * 1.2;
      const clipped =
        (el.scrollHeight > el.clientHeight + 1 && (style.overflowY === "hidden" || style.overflowY === "clip" || style.overflow === "hidden")) ||
        (el.scrollWidth > el.clientWidth + 1 && (style.overflowX === "hidden" || style.overflowX === "clip" || style.textOverflow === "ellipsis"));
      if (lineHeight + 0.1 < fontSize * 1.05 || clipped) {
        findings.push({
          selector: selectorOf(el),
          bbox: boxOf(el),
          principle_id: "layout.text-clip",
          severity: "major",
          evidence: clipped
            ? `${selectorOf(el)} clips CJK glyphs (${Math.round(el.scrollHeight - el.clientHeight)}px vertical overflow).`
            : `${selectorOf(el)} sets CJK line-height ${lineHeight.toFixed(1)}px on ${fontSize}px type, which clips ideograph ink.`,
        });
      }
      if (findings.length >= 6) break;
    }
    return findings;
  });
}

export function looksLikeCjk(text: string): boolean {
  return CJK.test(text);
}
