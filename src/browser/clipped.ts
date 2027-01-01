import type { Page } from "playwright";
import type { AuditDraft } from "./scheme.js";

export async function auditClippedControls(page: Page): Promise<AuditDraft[]> {
  return page.evaluate(() => {
    const deep = (window as unknown as {
      __eyelineDeep?: {
        queryAllDeep: (selector: string) => Element[];
        parentDeep: (node: Element | null) => Element | null;
        containsDeep: (ancestor: Element, node: Element) => boolean;
      };
    }).__eyelineDeep;
    const queryAll = (selector: string): HTMLElement[] =>
      (deep ? deep.queryAllDeep(selector) : Array.from(document.querySelectorAll(selector))) as HTMLElement[];
    const parentDeep = (node: Element | null): Element | null => {
      if (deep) return deep.parentDeep(node);
      if (!node) return null;
      if (node.parentElement) return node.parentElement;
      const root = node.getRootNode();
      return root instanceof ShadowRoot ? root.host : null;
    };
    const containsDeep = (ancestor: Element, node: Element): boolean => {
      if (deep) return deep.containsDeep(ancestor, node);
      return ancestor.contains(node);
    };

    const findings: AuditDraft[] = [];
    const modal = queryAll("[aria-modal='true'], dialog[open]")[0] ?? null;
    const controls = queryAll("button, a[href], input, select, textarea, [role='button']");
    for (const el of controls) {
      if (modal && !containsDeep(modal, el)) continue;
      const style = getComputedStyle(el);
      const rect = el.getBoundingClientRect();
      if (style.display === "none" || style.visibility === "hidden" || rect.width < 8 || rect.height < 8) continue;
      if (el.hasAttribute("disabled") || el.getAttribute("aria-disabled") === "true" || style.pointerEvents === "none") continue;
      if (rect.bottom < 0 || rect.top > window.innerHeight || rect.right < 0 || rect.left > window.innerWidth) continue;
      if (rect.right < 8 || rect.bottom < 8) continue;
      let parent = parentDeep(el);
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
        parent = parentDeep(parent);
      }
      if (findings.length >= 6) break;
    }
    return findings;
  });
}

export async function auditCoveredControls(page: Page): Promise<AuditDraft[]> {
  return page.evaluate(() => {
    const deep = (window as unknown as {
      __eyelineDeep?: {
        queryAllDeep: (selector: string) => Element[];
        parentDeep: (node: Element | null) => Element | null;
        containsDeep: (ancestor: Element, node: Element) => boolean;
        closestDeep: (node: Element | null, selector: string) => Element | null;
        clientRects: (el: Element) => DOMRect[];
      };
    }).__eyelineDeep;
    const queryAll = (selector: string): HTMLElement[] =>
      (deep ? deep.queryAllDeep(selector) : Array.from(document.querySelectorAll(selector))) as HTMLElement[];
    const containsDeep = (ancestor: Element, node: Element): boolean => {
      if (deep) return deep.containsDeep(ancestor, node);
      let current: Element | null = node;
      while (current) {
        if (current === ancestor) return true;
        current = current.parentElement ?? (current.getRootNode() instanceof ShadowRoot ? (current.getRootNode() as ShadowRoot).host : null);
      }
      return false;
    };
    const closestDeep = (node: Element | null, selector: string): Element | null => {
      if (deep) return deep.closestDeep(node, selector);
      return node?.closest(selector) ?? null;
    };
    const rectsOf = (el: Element): DOMRect[] => {
      if (deep) return deep.clientRects(el);
      const rects = Array.from(el.getClientRects()).filter((rect) => rect.width >= 2 && rect.height >= 2);
      return rects.length > 0 ? rects : [el.getBoundingClientRect()];
    };
    const nameOf = (el: Element): string =>
      (el.getAttribute("aria-label") || el.textContent || "").replace(/\s+/g, " ").trim().toLowerCase().slice(0, 48);
    const ownsHit = (el: Element, top: Element): boolean => {
      if (top === el || containsDeep(el, top) || containsDeep(top, el)) return true;
      const host = closestDeep(top, "a[href], button, [role='button'], summary, label");
      if (host && (host === el || containsDeep(el, host) || containsDeep(host, el))) return true;
      const elName = nameOf(el);
      const topName = nameOf(host ?? top);
      if (elName && topName && (elName === topName || elName.includes(topName) || topName.includes(elName))) return true;
      return false;
    };

    const modal = queryAll("[aria-modal='true'], dialog[open]")[0] ?? null;
    const findings: AuditDraft[] = [];
    const controls = queryAll("button, a[href], [role='button']");
    for (const el of controls) {
      if (modal && !containsDeep(modal, el)) continue;
      const style = getComputedStyle(el);
      const rect = el.getBoundingClientRect();
      if (style.display === "none" || style.visibility === "hidden" || rect.width < 8 || rect.height < 8) continue;
      if (el.hasAttribute("disabled") || el.getAttribute("aria-disabled") === "true" || style.pointerEvents === "none") continue;
      if (Number(style.opacity) === 0) continue;
      const fragments = rectsOf(el).filter((box) => {
        const x = box.left + box.width / 2;
        const y = box.top + box.height / 2;
        return x >= 0 && y >= 0 && x <= window.innerWidth && y <= window.innerHeight;
      });
      if (fragments.length === 0) continue;
      const covered = fragments.every((box) => {
        const x = box.left + box.width / 2;
        const y = box.top + box.height / 2;
        const top = document.elementFromPoint(x, y);
        return Boolean(top && !ownsHit(el, top));
      });
      if (!covered) continue;
      const sample = fragments[0]!;
      const top = document.elementFromPoint(sample.left + sample.width / 2, sample.top + sample.height / 2);
      if (top && closestDeep(top, "summary") && closestDeep(el, "nav, aside, [role='navigation']")) continue;
      const label = (el.getAttribute("aria-label") || el.textContent || "control").replace(/\s+/g, " ").trim().slice(0, 42);
      if (/skip to|jump to content|إذهب الى المحتوى|اذهب الى المحتوى|تخطي إلى المحتوى|דלג לתוכן/i.test(label)) continue;
      const cover = (top?.getAttribute("aria-label") || top?.textContent || top?.tagName || "overlay").replace(/\s+/g, " ").trim().slice(0, 42);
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
