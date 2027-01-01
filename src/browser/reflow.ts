import type { Page } from "playwright";
import type { AuditDraft } from "./scheme.js";

export async function applyReflowZoom(page: Page): Promise<{ width: number; height: number; zoomed: boolean }> {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.evaluate(() => {
    document.documentElement.style.setProperty("zoom", "2");
  });
  await page.waitForTimeout(120);
  const afterZoom = await page.evaluate(() => ({ width: window.innerWidth, height: window.innerHeight }));
  if (afterZoom.width > 700) {
    await page.setViewportSize({ width: 640, height: 360 });
    await page.evaluate(() => {
      document.documentElement.style.removeProperty("zoom");
    });
    await page.waitForTimeout(80);
    return { width: 640, height: 360, zoomed: false };
  }
  return { width: afterZoom.width, height: afterZoom.height, zoomed: true };
}

export async function auditReflow(page: Page): Promise<AuditDraft[]> {
  return page.evaluate(() => {
    const findings: AuditDraft[] = [];
    const vw = window.innerWidth;
    const doc = document.documentElement;
    const body = document.body;
    const overflow = Math.max(0, Math.max(doc.scrollWidth, body?.scrollWidth ?? 0) - vw);
    if (overflow > 2) {
      findings.push({
        selector: "html",
        bbox: { x: 0, y: 0, width: vw, height: window.innerHeight },
        principle_id: "layout.reflow-overflow",
        severity: "major",
        evidence: `200% zoom / 320–640px reflow leaks ${overflow}px of horizontal scroll.`,
      });
    }

    const visible = (el: Element): boolean => {
      const style = getComputedStyle(el);
      const rect = el.getBoundingClientRect();
      return style.display !== "none" && style.visibility !== "hidden" && rect.width >= 4 && rect.height >= 4;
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
    const iou = (a: DOMRect, b: DOMRect): number => {
      const x = Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left));
      const y = Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
      const inter = x * y;
      const union = a.width * a.height + b.width * b.height - inter;
      return union <= 0 ? 0 : inter / union;
    };

    const visibleBox = (el: Element): DOMRect => {
      const rect = el.getBoundingClientRect();
      let left = rect.left;
      let top = rect.top;
      let right = rect.right;
      let bottom = rect.bottom;
      let parent = el.parentElement;
      while (parent) {
        const style = getComputedStyle(parent);
        if (/(hidden|clip|scroll|auto)/.test(`${style.overflow} ${style.overflowX} ${style.overflowY}`)) {
          const box = parent.getBoundingClientRect();
          left = Math.max(left, box.left);
          top = Math.max(top, box.top);
          right = Math.min(right, box.right);
          bottom = Math.min(bottom, box.bottom);
        }
        parent = parent.parentElement;
      }
      return new DOMRect(left, top, Math.max(0, right - left), Math.max(0, bottom - top));
    };
    const navItems = Array.from(document.querySelectorAll("nav a, nav button, header a, header button, [role='navigation'] a"))
      .filter(visible)
      .filter((el) => {
        const box = visibleBox(el);
        return box.width >= 4 && box.height >= 4;
      })
      .slice(0, 24);
    for (let i = 0; i < navItems.length; i += 1) {
      for (let j = i + 1; j < navItems.length; j += 1) {
        const a = navItems[i]!;
        const b = navItems[j]!;
        if (a.contains(b) || b.contains(a)) continue;
        const aBox = visibleBox(a);
        const bBox = visibleBox(b);
        const overlap = iou(aBox, bBox);
        const overlapW = Math.max(0, Math.min(aBox.right, bBox.right) - Math.max(aBox.left, bBox.left));
        const overlapH = Math.max(0, Math.min(aBox.bottom, bBox.bottom) - Math.max(aBox.top, bBox.top));
        if (overlap >= 0.12 || (overlapW >= 12 && overlapH >= 12)) {
          findings.push({
            selector: selectorOf(a),
            bbox: boxOf(a),
            principle_id: "layout.reflow-overlap",
            severity: "major",
            evidence: `Nav/header items overlap at 200% reflow (IoU ${overlap.toFixed(2)}).`,
          });
        }
      }
    }

    const controls = Array.from(document.querySelectorAll<HTMLElement>("button, a, input, select, textarea, [role='button'], [role='dialog'], dialog"))
      .filter(visible)
      .slice(0, 40);
    for (const el of controls) {
      const rect = el.getBoundingClientRect();
      const clipped =
        el.scrollWidth > el.clientWidth + 2 ||
        rect.right > vw + 2 ||
        rect.left < -2 ||
        (rect.width > 0 && rect.height > 0 && (rect.bottom < 0 || rect.top > window.innerHeight + 40) === false && getComputedStyle(el).overflow === "hidden" && el.scrollWidth > el.clientWidth + 2);
      const offRight = rect.left >= vw - 2 || rect.right > vw + 8;
      if ((clipped || offRight) && (el.tagName === "BUTTON" || el.getAttribute("role") === "dialog" || el.tagName === "DIALOG" || el.tagName === "INPUT")) {
        findings.push({
          selector: selectorOf(el),
          bbox: boxOf(el),
          principle_id: "layout.reflow-clip",
          severity: "major",
          evidence: `${selectorOf(el)} is clipped or pushed outside the 200% reflow viewport.`,
        });
      }
    }

    const ctas = Array.from(document.querySelectorAll<HTMLElement>("button, a, input[type='submit']"))
      .filter(visible)
      .filter((el) => {
        const label = `${el.getAttribute("aria-label") ?? ""} ${el.textContent ?? ""}`.replace(/\s+/g, " ").trim().toLowerCase();
        const chrome = `${typeof el.className === "string" ? el.className : ""} ${el.id}`.toLowerCase();
        const buttonLike = el.tagName === "BUTTON" || el.getAttribute("role") === "button" || el.getAttribute("type") === "submit";
        const namedCta = /(^|[\s_-])(primary|cta)([\s_-]|$)/.test(chrome);
        const shortAction = label.length > 0 && label.length <= 28 && /^(get started|sign up|sign in|continue|buy now|checkout|save|submit|pay now)\b/.test(label);
        return el.getAttribute("type") === "submit" || namedCta || (buttonLike && /(get started|sign up|continue|buy|checkout|save|submit|pay)/.test(label)) || shortAction;
      })
      .slice(0, 8);
    for (const el of ctas) {
      const rect = el.getBoundingClientRect();
      const style = getComputedStyle(el);
      const gone =
        style.display === "none" ||
        style.visibility === "hidden" ||
        Number(style.opacity) === 0 ||
        rect.width < 4 ||
        rect.height < 4 ||
        rect.right < 0 ||
        rect.left > vw ||
        rect.bottom < 0;
      if (gone) {
        findings.push({
          selector: selectorOf(el),
          bbox: boxOf(el),
          principle_id: "layout.reflow-cta",
          severity: "critical",
          evidence: `Primary CTA ${selectorOf(el)} disappears or leaves the viewport at 200% reflow.`,
        });
      }
    }

    const seen = new Set<string>();
    return findings.filter((finding) => {
      const key = `${finding.principle_id}|${finding.selector}|${finding.evidence}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    }).slice(0, 12);
  });
}
