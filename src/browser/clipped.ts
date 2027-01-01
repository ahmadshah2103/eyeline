import type { Page } from "playwright";
import type { AuditDraft } from "./scheme.js";

export async function auditClippedControls(page: Page): Promise<AuditDraft[]> {
  return page.evaluate(() => {
    const findings: AuditDraft[] = [];
    const modal = document.querySelector("[aria-modal='true'], dialog[open]");
    const controls = Array.from(document.querySelectorAll<HTMLElement>("button, a[href], input, select, textarea, [role='button']"));
    for (const el of controls) {
      if (modal && !modal.contains(el)) continue;
      const style = getComputedStyle(el);
      const rect = el.getBoundingClientRect();
      if (style.display === "none" || style.visibility === "hidden" || rect.width < 8 || rect.height < 8) continue;
      if (rect.bottom < 0 || rect.top > window.innerHeight) continue;
      let parent = el.parentElement;
      while (parent) {
        const parentStyle = getComputedStyle(parent);
        if (/(auto|scroll|hidden|clip)/.test(parentStyle.overflowX)) {
          const box = parent.getBoundingClientRect();
          const visible = Math.min(rect.right, box.right, window.innerWidth) - Math.max(rect.left, box.left, 0);
          if (visible < rect.width * 0.6 && (rect.right > box.right + 2 || rect.left < box.left - 2 || rect.right > window.innerWidth + 2)) {
            const label = (el.getAttribute("aria-label") || el.textContent || el.tagName).replace(/\s+/g, " ").trim().slice(0, 40);
            findings.push({
              selector: el.id ? `#${CSS.escape(el.id)}` : `${el.tagName.toLowerCase()}[${label}]`,
              bbox: { x: rect.x, y: rect.y, width: rect.width, height: rect.height },
              principle_id: "layout.clipped-control",
              severity: "major",
              evidence: `${label || el.tagName.toLowerCase()} is clipped by a horizontal scroll container and is not fully visible.`,
            });
            break;
          }
        }
        parent = parent.parentElement;
      }
      if (findings.length >= 6) break;
    }
    return findings;
  });
}

export async function auditCoveredControls(page: Page): Promise<AuditDraft[]> {
  return page.evaluate(() => {
    const modal = document.querySelector("[aria-modal='true'], dialog[open]");
    const findings: AuditDraft[] = [];
    const controls = Array.from(document.querySelectorAll<HTMLElement>("button, a[href], [role='button']"));
    for (const el of controls) {
      if (modal && !modal.contains(el)) continue;
      const style = getComputedStyle(el);
      const rect = el.getBoundingClientRect();
      if (style.display === "none" || style.visibility === "hidden" || rect.width < 8 || rect.height < 8) continue;
      const x = rect.left + rect.width / 2;
      const y = rect.top + rect.height / 2;
      if (x < 0 || y < 0 || x > window.innerWidth || y > window.innerHeight) continue;
      const top = document.elementFromPoint(x, y);
      if (!top || top === el || el.contains(top)) continue;
      const label = (el.getAttribute("aria-label") || el.textContent || "control").replace(/\s+/g, " ").trim().slice(0, 42);
      const cover = (top.getAttribute("aria-label") || top.textContent || top.tagName).replace(/\s+/g, " ").trim().slice(0, 42);
      findings.push({
        selector: el.id ? `#${CSS.escape(el.id)}` : `${el.tagName.toLowerCase()}[${label}]`,
        bbox: { x: rect.x, y: rect.y, width: rect.width, height: rect.height },
        principle_id: "layout.occlusion",
        severity: "major",
        evidence: `"${label}" is covered by "${cover}" at the hit-test point.`,
      });
      if (findings.length >= 6) break;
    }
    return findings;
  });
}
