import type { Page } from "playwright";
import type { AuditDraft } from "./scheme.js";

export async function auditHiddenPanels(page: Page): Promise<AuditDraft[]> {
  const viewport = page.viewportSize();
  if (!viewport || viewport.width > 480) return [];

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
    const textOf = (el: Element): string => (el.textContent || "").replace(/\s+/g, " ").trim();
    const isHidden = (el: HTMLElement): boolean => {
      const style = getComputedStyle(el);
      const rect = el.getBoundingClientRect();
      return (
        style.display === "none" ||
        style.visibility === "hidden" ||
        Number(style.opacity) === 0 ||
        rect.width < 8 ||
        rect.height < 8 ||
        rect.right < 0 ||
        rect.left > window.innerWidth
      );
    };
    const panels = Array.from(
      document.querySelectorAll<HTMLElement>("aside, [role='complementary'], [class*='inspector'], [id*='inspector'], [class*='sidebar'], [id*='sidebar']"),
    ).filter((el) => textOf(el).length >= 8);

    const revealers = Array.from(document.querySelectorAll<HTMLElement>("button, [role='button'], a[href], summary")).filter((el) => {
      const style = getComputedStyle(el);
      const rect = el.getBoundingClientRect();
      if (style.display === "none" || style.visibility === "hidden" || rect.width < 8 || rect.height < 8) return false;
      const blob = `${el.getAttribute("aria-label") ?? ""} ${el.getAttribute("aria-controls") ?? ""} ${el.textContent ?? ""} ${el.id} ${el.className}`.toLowerCase();
      return /(menu|nav|sidebar|inspector|panel|drawer)/.test(blob) || el.getAttribute("aria-expanded") !== null;
    });

    for (const panel of panels.slice(0, 6)) {
      if (!isHidden(panel)) continue;
      const panelId = panel.id;
      const hasReveal = revealers.some((control) => {
        const controls = control.getAttribute("aria-controls");
        if (panelId && controls && controls.split(/\s+/).includes(panelId)) return true;
        const blob = `${control.getAttribute("aria-label") ?? ""} ${control.textContent ?? ""}`.toLowerCase();
        if (/(inspector|sidebar)/.test(`${panel.className} ${panel.id}`.toLowerCase()) && /(inspector|details|panel)/.test(blob)) return true;
        if (panel.tagName === "ASIDE" && /(menu|nav|sidebar)/.test(blob)) return true;
        return false;
      });
      if (hasReveal) continue;
      findings.push({
        selector: selectorOf(panel),
        bbox: null,
        principle_id: "layout.hidden-panel",
        severity: "major",
        evidence: `${selectorOf(panel)} is hidden on this mobile viewport and no visible control reopens the navigation or inspector.`,
      });
    }

    const seen = new Set<string>();
    return findings.filter((finding) => {
      const key = `${finding.principle_id}|${finding.selector}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  });
}
