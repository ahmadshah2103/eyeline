import type { Page } from "playwright";
import type { BBox, Severity } from "../types.js";

export interface InteractiveDraft {
  selector: string | null;
  bbox: BBox | null;
  principle_id: string;
  severity: Severity;
  evidence: string;
}

const TAB_LIMIT = 15;

export async function runInteractiveAudit(page: Page): Promise<InteractiveDraft[]> {
  const findings: InteractiveDraft[] = [];
  findings.push(...(await auditKeyboard(page)));
  findings.push(...(await auditPointerOnlyControls(page)));
  findings.push(...(await auditForms(page)));
  findings.push(...(await auditModal(page)));
  return findings;
}

async function auditKeyboard(page: Page): Promise<InteractiveDraft[]> {
  const findings: InteractiveDraft[] = [];
  const baseline = await page.evaluate(() => {
    const visible = (el: Element): boolean => {
      const style = getComputedStyle(el);
      const rect = el.getBoundingClientRect();
      return style.display !== "none" && style.visibility !== "hidden" && rect.width >= 2 && rect.height >= 2;
    };
    const selectorOf = (el: Element): string => {
      if (el.id) return `#${CSS.escape(el.id)}`;
      const tag = el.tagName.toLowerCase();
      const name = (el.getAttribute("aria-label") || el.textContent || "").replace(/\s+/g, " ").trim().slice(0, 40);
      return name ? `${tag}[${name}]` : tag;
    };
    const deep = (window as unknown as { __eyelineDeep?: { queryAllDeep: (selector: string) => Element[] } }).__eyelineDeep;
    const focusables = (
      deep
        ? deep.queryAllDeep('a[href], button, input, select, textarea, summary, [tabindex]:not([tabindex="-1"])')
        : Array.from(document.querySelectorAll('a[href], button, input, select, textarea, summary, [tabindex]:not([tabindex="-1"])'))
    ).filter((el) => {
      if (el.hasAttribute("disabled") || el.getAttribute("aria-hidden") === "true") return false;
      if (visible(el)) return true;
      if (!(el instanceof HTMLElement) || !el.id) return false;
      const label = document.querySelector(`label[for="${CSS.escape(el.id)}"]`);
      return Boolean(label && visible(label));
    }) as HTMLElement[];
    return focusables.slice(0, 40).map((el) => {
      const rect = el.getBoundingClientRect();
      const visual =
        rect.width >= 4 && rect.height >= 4
          ? el
          : ((el.id ? document.querySelector(`label[for="${CSS.escape(el.id)}"]`) : null) as HTMLElement | null) ?? el;
      const style = getComputedStyle(visual);
      const box = visual.getBoundingClientRect();
      return {
        selector: selectorOf(el),
        outline: `${style.outlineStyle}|${style.outlineWidth}|${style.outlineColor}`,
        shadow: style.boxShadow,
        border: `${style.borderTopStyle}|${style.borderTopWidth}|${style.borderTopColor}`,
        bbox: { x: box.x, y: box.y, width: box.width, height: box.height },
      };
    });
  });

  await page.evaluate(() => {
    const active = document.activeElement;
    if (active instanceof HTMLElement) active.blur();
    (document.body as HTMLElement | null)?.focus?.();
  });

  const seen: string[] = [];
  let stuck = 0;
  let previous = "";
  for (let i = 0; i < TAB_LIMIT; i += 1) {
    await page.keyboard.press("Tab");
    const focused = await page.evaluate(() => {
      const deep = (window as unknown as { __eyelineDeep?: { deepActiveElement: () => Element | null; queryAllDeep: (selector: string) => Element[] } }).__eyelineDeep;
      let el: Element | null = deep?.deepActiveElement() ?? document.activeElement;
      if (el instanceof HTMLElement && el.shadowRoot) {
        const inner = el.shadowRoot.activeElement ?? el.shadowRoot.querySelector("button, a, input, select, textarea, [tabindex]");
        if (inner) el = inner;
      }
      if (!(el instanceof HTMLElement) || el === document.body || el === document.documentElement) {
        return null;
      }
      const visualFor = (node: HTMLElement): HTMLElement => {
        const rect = node.getBoundingClientRect();
        if (rect.width >= 4 && rect.height >= 4) return node;
        if (node.id) {
          const label = (deep?.queryAllDeep(`label[for="${CSS.escape(node.id)}"]`)[0] ?? document.querySelector(`label[for="${CSS.escape(node.id)}"]`)) as HTMLElement | null;
          if (label) return label;
        }
        const wrapped = node.closest("label");
        return wrapped instanceof HTMLElement ? wrapped : node;
      };
      const visual = visualFor(el);
      const style = getComputedStyle(visual);
      const parentStyle = visual.parentElement ? getComputedStyle(visual.parentElement) : null;
      const rect = visual.getBoundingClientRect();
      const selector = visual.id
        ? `#${CSS.escape(visual.id)}`
        : el.id
          ? `#${CSS.escape(el.id)}`
          : `${visual.tagName.toLowerCase()}[${(visual.getAttribute("aria-label") || visual.textContent || "").replace(/\s+/g, " ").trim().slice(0, 40)}]`;
      const stickyCover = (() => {
        const cx = rect.left + rect.width / 2;
        const cy = rect.top + Math.min(8, rect.height / 2);
        if (cx < 0 || cy < 0 || cx > window.innerWidth || cy > window.innerHeight) return null;
        const top = document.elementFromPoint(cx, cy);
        if (!top || visual === top || visual.contains(top) || top.contains(visual)) return null;
        let current: Element | null = top;
        while (current) {
          const currentStyle = getComputedStyle(current);
          if (currentStyle.position === "sticky" || currentStyle.position === "fixed") {
            return (current.getAttribute("aria-label") || current.textContent || current.tagName).replace(/\s+/g, " ").trim().slice(0, 42);
          }
          current = current.parentElement;
        }
        return null;
      })();
      return {
        selector,
        outline: `${style.outlineStyle}|${style.outlineWidth}|${style.outlineColor}`,
        outlineVisible:
          (style.outlineStyle !== "none" && Number.parseFloat(style.outlineWidth) >= 1) ||
          Boolean(parentStyle && parentStyle.outlineStyle !== "none" && Number.parseFloat(parentStyle.outlineWidth) >= 1),
        shadow: style.boxShadow,
        border: `${style.borderTopStyle}|${style.borderTopWidth}|${style.borderTopColor}`,
        stickyCover,
        bbox: {
          x: Number(rect.x.toFixed(1)),
          y: Number(rect.y.toFixed(1)),
          width: Number(rect.width.toFixed(1)),
          height: Number(rect.height.toFixed(1)),
        },
      };
    });
    if (!focused) continue;
    if (focused.selector === previous) {
      stuck += 1;
      if (stuck >= 3) {
        findings.push({
          selector: focused.selector,
          bbox: focused.bbox,
          principle_id: "a11y.focus-trap",
          severity: "critical",
          evidence: `Tab focus stayed on ${focused.selector} for ${stuck + 1} consecutive presses.`,
        });
        break;
      }
    } else {
      stuck = 0;
    }
    previous = focused.selector;
    seen.push(focused.selector);

    const before = baseline.find((item) => item.selector === focused.selector);
    const outlineChanged = Boolean(before && before.outline !== focused.outline);
    const shadowChanged = Boolean(before && before.shadow !== focused.shadow && focused.shadow !== "none");
    const borderChanged = Boolean(before && before.border !== focused.border);
    const hasIndicator = focused.outlineVisible || shadowChanged || outlineChanged || borderChanged;
    if (!hasIndicator) {
      findings.push({
        selector: focused.selector,
        bbox: focused.bbox,
        principle_id: "a11y.focus-visible",
        severity: "major",
        evidence: `${focused.selector} received keyboard focus without a visible outline, box-shadow, or border change.`,
      });
    }
    if (focused.stickyCover) {
      findings.push({
        selector: focused.selector,
        bbox: focused.bbox,
        principle_id: "layout.occlusion",
        severity: "major",
        evidence: `${focused.selector} received keyboard focus while covered by sticky/fixed chrome "${focused.stickyCover}".`,
      });
    }
  }

  const unique = new Set(seen);
  if (baseline.length >= 6 && unique.size > 0 && unique.size <= 2 && seen.length >= 8) {
    findings.push({
      selector: seen[0] ?? null,
      bbox: null,
      principle_id: "a11y.focus-trap",
      severity: "critical",
      evidence: `Tab order cycled through only ${unique.size} control(s) across ${seen.length} presses while ${baseline.length} focusable elements are visible.`,
    });
  }

  return dedupeDrafts(findings).slice(0, 8);
}

async function auditForms(page: Page): Promise<InteractiveDraft[]> {
  const snapshot = await page.evaluate(() => {
    const visible = (el: Element): boolean => {
      const style = getComputedStyle(el);
      const rect = el.getBoundingClientRect();
      return style.display !== "none" && style.visibility !== "hidden" && rect.width >= 2 && rect.height >= 2;
    };
    const selectorOf = (el: Element): string => (el.id ? `#${CSS.escape(el.id)}` : el.tagName.toLowerCase());
    const labeled = (el: HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement): boolean => {
      if (el.getAttribute("aria-label")?.trim()) return true;
      if (el.getAttribute("aria-labelledby")?.trim()) return true;
      if (el.id) {
        const forLabel = deep
          ? deep.queryAllDeep(`label[for="${CSS.escape(el.id)}"]`).length > 0
          : Boolean(document.querySelector(`label[for="${CSS.escape(el.id)}"]`));
        if (forLabel) return true;
      }
      if (el.closest("label")) return true;
      const root = el.getRootNode();
      if (root instanceof ShadowRoot && el.id && root.querySelector(`label[for="${CSS.escape(el.id)}"]`)) return true;
      return false;
    };
    const deep = (window as unknown as { __eyelineDeep?: { queryAllDeep: (selector: string) => Element[] } }).__eyelineDeep;
    const fields = ((deep ? deep.queryAllDeep("input, select, textarea") : Array.from(document.querySelectorAll("input, select, textarea"))) as Array<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>)
      .filter((el) => visible(el) && el.type !== "hidden" && el.type !== "submit" && el.type !== "button" && el.type !== "reset")
      .slice(0, 16)
      .map((el) => {
        const rect = el.getBoundingClientRect();
        return {
          selector: selectorOf(el),
          labeled: labeled(el),
          required: el.required || el.getAttribute("aria-required") === "true",
          invalid: el.getAttribute("aria-invalid") === "true" || el.classList.contains("error") || el.classList.contains("invalid"),
          bbox: { x: rect.x, y: rect.y, width: rect.width, height: rect.height },
        };
      });
    const buttons = ((deep ? deep.queryAllDeep("button, input[type='submit'], input[type='button']") : Array.from(document.querySelectorAll("button, input[type='submit'], input[type='button']"))) as Array<HTMLButtonElement | HTMLInputElement>)
      .filter((el) => visible(el))
      .slice(0, 16)
      .map((el) => {
        const style = getComputedStyle(el);
        const rect = el.getBoundingClientRect();
        const disabled = el.hasAttribute("disabled") || el.getAttribute("aria-disabled") === "true";
        const loading = el.getAttribute("aria-busy") === "true" || /(^|[\s_-])(loading|pending|busy)([\s_-]|$)/i.test(`${el.className} ${el.getAttribute("aria-label") ?? ""}`);
        return {
          selector: selectorOf(el),
          disabled,
          loading,
          opacity: Number(style.opacity),
          cursor: style.cursor,
          name: (el.getAttribute("aria-label") || el.textContent || "").replace(/\s+/g, " ").trim(),
          bbox: { x: rect.x, y: rect.y, width: rect.width, height: rect.height },
        };
      });
    const formCount = (deep ? deep.queryAllDeep("form") : Array.from(document.querySelectorAll("form"))).length;
    const errorVisible = Boolean(
      document.querySelector("[aria-invalid='true'], [role='alert'], .error, .invalid, [data-error]"),
    );
    return { fields, buttons, formCount, errorVisible, local: location.protocol === "file:" };
  });

  const findings: InteractiveDraft[] = [];
  if (snapshot.formCount === 0 && snapshot.fields.length === 0) return findings;

  for (const field of snapshot.fields) {
    if (!field.labeled) {
      findings.push({
        selector: field.selector,
        bbox: field.bbox,
        principle_id: "a11y.form-label",
        severity: "major",
        evidence: `${field.selector} has no associated <label>, aria-label, or aria-labelledby.`,
      });
    }
    if (field.invalid && !snapshot.errorVisible) {
      findings.push({
        selector: field.selector,
        bbox: field.bbox,
        principle_id: "a11y.form-error",
        severity: "major",
        evidence: `${field.selector} is marked invalid without visible error feedback or aria-invalid messaging.`,
      });
    }
  }

  for (const button of snapshot.buttons) {
    if (button.disabled && button.opacity > 0.92 && button.cursor !== "not-allowed" && button.cursor !== "default") {
      findings.push({
        selector: button.selector,
        bbox: button.bbox,
        principle_id: "a11y.button-state",
        severity: "minor",
        evidence: `${button.selector} is disabled but still looks enabled (opacity ${button.opacity}, cursor ${button.cursor}).`,
      });
    }
    if (button.loading && !/load|saving|pending|working/i.test(button.name) && button.name.length > 0) {
      findings.push({
        selector: button.selector,
        bbox: button.bbox,
        principle_id: "a11y.button-state",
        severity: "minor",
        evidence: `${button.selector} is in a loading state without clear busy copy or aria-busy labeling.`,
      });
    }
  }

  if (snapshot.local && snapshot.formCount > 0 && snapshot.fields.some((field) => field.required)) {
    const submit = page.locator("form button[type='submit'], form input[type='submit'], form button:not([type])").first();
    if (await submit.count()) {
      await submit.click({ timeout: 1500 }).catch(() => undefined);
      await page.waitForTimeout(120);
      const after = await page.evaluate(() => {
        const invalid = Array.from(document.querySelectorAll("input, select, textarea")).filter(
          (el) => el.getAttribute("aria-invalid") === "true" || (el as HTMLInputElement).validity?.valid === false,
        );
        const feedback = Boolean(document.querySelector("[role='alert'], .error, .invalid, [data-error], [aria-live]"));
        const ariaInvalid = invalid.some((el) => el.getAttribute("aria-invalid") === "true");
        return { invalidCount: invalid.length, feedback, ariaInvalid };
      });
      if (after.invalidCount > 0 && !after.feedback && !after.ariaInvalid) {
        findings.push({
          selector: "form",
          bbox: null,
          principle_id: "a11y.form-error",
          severity: "major",
          evidence: "Submitting the empty required form produced no aria-invalid state and no visible error feedback.",
        });
      }
    }
  }

  return dedupeDrafts(findings).slice(0, 8);
}

async function auditPointerOnlyControls(page: Page): Promise<InteractiveDraft[]> {
  return page.evaluate(() => {
    const visible = (el: Element): boolean => {
      const style = getComputedStyle(el);
      const rect = el.getBoundingClientRect();
      return style.display !== "none" && style.visibility !== "hidden" && rect.width >= 8 && rect.height >= 8;
    };
    const focusable = (el: Element): boolean => {
      if (!(el instanceof HTMLElement)) return false;
      if (el.hasAttribute("disabled") || el.getAttribute("aria-hidden") === "true") return false;
      const tag = el.tagName.toLowerCase();
      if (tag === "a" && (el as HTMLAnchorElement).href) return true;
      if (["button", "input", "select", "textarea", "summary"].includes(tag)) return true;
      const tabIndex = el.getAttribute("tabindex");
      return tabIndex !== null && tabIndex !== "-1";
    };
    const selectorOf = (el: Element): string => {
      if (el.id) return `#${CSS.escape(el.id)}`;
      const tag = el.tagName.toLowerCase();
      const name = (el.getAttribute("aria-label") || el.textContent || "").replace(/\s+/g, " ").trim().slice(0, 48);
      return name ? `${tag}[${name}]` : tag;
    };
    const modal = document.querySelector("[aria-modal='true'], dialog[open]");
    const candidates = Array.from(document.querySelectorAll<HTMLElement>("tr, [role='row'], .clickable, [data-clickable]")).filter(
      (el) => visible(el) && getComputedStyle(el).cursor === "pointer" && !focusable(el) && !(modal && !modal.contains(el)),
    );
    const findings: Array<{
      selector: string | null;
      bbox: { x: number; y: number; width: number; height: number } | null;
      principle_id: string;
      severity: "critical" | "major" | "minor";
      evidence: string;
    }> = [];
    for (const el of candidates.slice(0, 4)) {
      if (el.closest("a, button, [role='button']")) continue;
      const rect = el.getBoundingClientRect();
      findings.push({
        selector: selectorOf(el),
        bbox: { x: rect.x, y: rect.y, width: rect.width, height: rect.height },
        principle_id: "a11y.keyboard-access",
        severity: "major",
        evidence: `${selectorOf(el)} is pointer-clickable (cursor: pointer) but is not in the keyboard tab order.`,
      });
    }
    return findings;
  });
}

async function auditModal(page: Page): Promise<InteractiveDraft[]> {
  const alreadyOpen = await page.evaluate(() => {
    const deep = (window as unknown as { __eyelineDeep?: { queryAllDeep: (selector: string) => Element[] } }).__eyelineDeep;
    const dialog = ((deep ? deep.queryAllDeep("[role='dialog'], [aria-modal='true'], dialog[open]") : Array.from(document.querySelectorAll("[role='dialog'], [aria-modal='true'], dialog[open]"))) as HTMLElement[]).find((el) => {
      const style = getComputedStyle(el);
      const rect = el.getBoundingClientRect();
      return style.display !== "none" && style.visibility !== "hidden" && rect.width > 40 && rect.height > 40;
    });
    return Boolean(dialog);
  });

  const trigger = alreadyOpen
    ? null
    : await page.evaluate(() => {
    const visible = (el: Element): boolean => {
      const style = getComputedStyle(el);
      const rect = el.getBoundingClientRect();
      return style.display !== "none" && style.visibility !== "hidden" && rect.width >= 8 && rect.height >= 8;
    };
    const deep = (window as unknown as { __eyelineDeep?: { queryAllDeep: (selector: string) => Element[] } }).__eyelineDeep;
    const candidates = ((deep
      ? deep.queryAllDeep("button, [role='button'], a[aria-haspopup], [aria-haspopup], [aria-controls], [data-modal-trigger]")
      : Array.from(document.querySelectorAll("button, [role='button'], a[aria-haspopup], [aria-haspopup], [aria-controls], [data-modal-trigger]"))) as HTMLElement[]).filter(visible);
    const ranked = candidates
      .map((el) => {
        const blob = `${el.getAttribute("aria-label") ?? ""} ${el.textContent ?? ""} ${el.getAttribute("aria-haspopup") ?? ""} ${el.id} ${el.className}`.toLowerCase();
        let score = 0;
        if (el.hasAttribute("aria-haspopup") || el.hasAttribute("data-modal-trigger")) score += 4;
        if (/\b(menu|search|dialog|modal|drawer|command|settings|engine|logs)\b/.test(blob) || /\bapi keys?\b/.test(blob)) score += 3;
        if (el.getAttribute("aria-expanded") === "false") score += 1;
        return { el, score, selector: el.id ? `#${CSS.escape(el.id)}` : "" };
      })
      .filter((item) => item.score >= 3)
      .sort((a, b) => b.score - a.score);
    const winner = ranked[0];
    if (!winner) return null;
    if (winner.el.id) return `#${CSS.escape(winner.el.id)}`;
    winner.el.setAttribute("data-eyeline-trigger", "1");
    return "[data-eyeline-trigger='1']";
  });

  if (!trigger && !alreadyOpen) return [];

  const beforeDialogs = await page.locator("[role='dialog'], [aria-modal='true'], dialog[open]").count();
  const beforeOverlays = await page.evaluate(() =>
    Array.from(document.querySelectorAll<HTMLElement>("body *"))
      .filter((el) => {
        const style = getComputedStyle(el);
        const rect = el.getBoundingClientRect();
        return style.display !== "none" && style.visibility !== "hidden" && rect.width > 80 && rect.height > 60;
      })
      .map((el) => el.id || `${el.tagName}:${el.className}`)
      .slice(0, 80),
  );
  if (trigger) {
    await page.locator(trigger).first().click({ timeout: 2000 }).catch(() => undefined);
    await page.waitForTimeout(180);
  }

  const opened = await page.evaluate(
    ({ prior, priorOverlays }) => {
      const visibleBox = (el: HTMLElement): boolean => {
        const style = getComputedStyle(el);
        const rect = el.getBoundingClientRect();
        return style.display !== "none" && style.visibility !== "hidden" && Number(style.opacity) !== 0 && rect.width > 40 && rect.height > 40;
      };
      const deep = (window as unknown as { __eyelineDeep?: { queryAllDeep: (selector: string) => Element[] } }).__eyelineDeep;
      const dialogs = ((deep ? deep.queryAllDeep("[role='dialog'], [aria-modal='true'], dialog[open]") : Array.from(document.querySelectorAll("[role='dialog'], [aria-modal='true'], dialog[open]"))) as HTMLElement[]).filter(visibleBox);
      let dialog = dialogs[0] ?? null;
      let semantic = Boolean(dialog);
      if (!dialog) {
        const overlays = Array.from(document.querySelectorAll<HTMLElement>("body *")).filter((el) => {
          if (!visibleBox(el)) return false;
          const style = getComputedStyle(el);
          const rect = el.getBoundingClientRect();
          const key = el.id || `${el.tagName}:${el.className}`;
          if (priorOverlays.includes(key) && style.display !== "none") {
            // still allow newly opened class toggles on the same node
          }
          const named = /(palette|modal|dialog|drawer|command|overlay|sheet)/i.test(`${el.className} ${el.id}`);
          const layered = style.position === "fixed" || style.position === "absolute" || Number(style.zIndex) >= 2;
          const large = rect.width >= Math.min(280, window.innerWidth * 0.45) && rect.height >= 80;
          return layered && (named || large) && !priorOverlays.includes(key);
        });
        const candidate =
          overlays.sort((a, b) => b.getBoundingClientRect().width * b.getBoundingClientRect().height - a.getBoundingClientRect().width * a.getBoundingClientRect().height)[0] ??
          Array.from(document.querySelectorAll<HTMLElement>(".open, [class*='palette'], [id*='command'], [id*='palette']")).find((el) => {
            if (!visibleBox(el)) return false;
            const style = getComputedStyle(el);
            return style.position === "fixed" || style.position === "absolute";
          }) ??
          null;
        if (candidate) {
          candidate.setAttribute("data-eyeline-overlay", "1");
          dialog = candidate;
          semantic = false;
        }
      }
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const corners: Array<[number, number]> = [
        [8, 8],
        [vw - 8, 8],
        [8, vh - 8],
        [vw - 8, vh - 8],
      ];
      let backdropHits = 0;
      for (const [x, y] of corners) {
        const top = document.elementFromPoint(x, y);
        if (!top) continue;
        if (dialog && (dialog === top || dialog.contains(top))) continue;
        const style = getComputedStyle(top);
        if (style.position === "fixed" || style.position === "sticky" || Number(style.opacity) < 1 || /(backdrop|overlay|scrim|mask)/i.test(`${top.className} ${top.id}`)) {
          backdropHits += 1;
        }
      }
      const rect = dialog?.getBoundingClientRect();
      const unlabeled = dialog
        ? Array.from(dialog.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>("input, textarea")).filter((el) => {
            if (el.type === "hidden" || el.type === "submit" || el.type === "button") return false;
            if (el.getAttribute("aria-label")?.trim() || el.getAttribute("aria-labelledby")?.trim()) return false;
            if (el.id && document.querySelector(`label[for="${CSS.escape(el.id)}"]`)) return false;
            if (el.closest("label")) return false;
            return true;
          }).length
        : 0;
      return {
        opened: Boolean(dialog) || dialogs.length > prior,
        selector: dialog?.id ? `#${CSS.escape(dialog.id)}` : dialog ? "[data-eyeline-overlay='1'], [role='dialog']" : null,
        bbox: rect ? { x: rect.x, y: rect.y, width: rect.width, height: rect.height } : null,
        backdropHits,
        semantic,
        unlabeled,
        modal: dialog?.getAttribute("aria-modal") === "true" || dialog?.tagName === "DIALOG",
      };
    },
    { prior: beforeDialogs, priorOverlays: beforeOverlays },
  );

  const findings: InteractiveDraft[] = [];
  if (!opened.opened) {
    await page.evaluate(() => {
      document.querySelector("[data-eyeline-trigger]")?.removeAttribute("data-eyeline-trigger");
      document.querySelector("[data-eyeline-overlay]")?.removeAttribute("data-eyeline-overlay");
    });
    return findings;
  }

  if (!opened.semantic) {
    findings.push({
      selector: opened.selector,
      bbox: opened.bbox,
      principle_id: "a11y.modal-semantics",
      severity: "major",
      evidence: "A command palette or overlay opened without role=\"dialog\", aria-modal, or a native <dialog>.",
    });
  }

  if (opened.unlabeled > 0) {
    findings.push({
      selector: opened.selector,
      bbox: opened.bbox,
      principle_id: "a11y.form-label",
      severity: "major",
      evidence: "The open overlay contains an input with no associated <label>, aria-label, or aria-labelledby.",
    });
  }

  const coversViewport = opened.bbox
    ? opened.bbox.width >= 0.9 * (await page.evaluate(() => window.innerWidth)) &&
      opened.bbox.height >= 0.9 * (await page.evaluate(() => window.innerHeight))
    : false;
  if (opened.backdropHits < 2 && !coversViewport) {
    findings.push({
      selector: opened.selector,
      bbox: opened.bbox,
      principle_id: "a11y.modal-backdrop",
      severity: "major",
      evidence: "Opened dialog/menu does not present a backdrop that occludes the page behind it.",
    });
  }

  const focusInsideDialog = async (): Promise<boolean> =>
    page.evaluate(() => {
      const deep = (window as unknown as { __eyelineDeep?: { queryAllDeep: (selector: string) => Element[]; deepActiveElement: () => Element | null; containsDeep: (ancestor: Element, node: Element) => boolean } }).__eyelineDeep;
      const dialog = ((deep ? deep.queryAllDeep("[role='dialog'], [aria-modal='true'], dialog[open], [data-eyeline-overlay='1']") : Array.from(document.querySelectorAll("[role='dialog'], [aria-modal='true'], dialog[open], [data-eyeline-overlay='1']"))) as HTMLElement[])[0] ?? null;
      const active = deep?.deepActiveElement() ?? document.activeElement;
      if (!dialog || !(active instanceof Element)) return false;
      return dialog === active || (deep ? deep.containsDeep(dialog, active) : dialog.contains(active));
    });

  if (opened.opened) {
    let contained = await focusInsideDialog();
    if (contained) {
      for (let i = 0; i < 8; i += 1) {
        await page.keyboard.press("Tab");
        if (!(await focusInsideDialog())) {
          contained = false;
          break;
        }
      }
    }
    if (!contained) {
      findings.push({
        selector: opened.selector,
        bbox: opened.bbox,
        principle_id: "a11y.modal-focus",
        severity: "critical",
        evidence: "Focus was not contained inside the open dialog/menu.",
      });
    }
  }

  await page.keyboard.press("Escape");
  await page.waitForTimeout(160);
  const stillOpen = await page.evaluate(() => {
    const deep = (window as unknown as { __eyelineDeep?: { queryAllDeep: (selector: string) => Element[] } }).__eyelineDeep;
    const dialogs = ((deep
      ? deep.queryAllDeep("[role='dialog'], [aria-modal='true'], dialog[open], [data-eyeline-overlay='1']")
      : Array.from(document.querySelectorAll("[role='dialog'], [aria-modal='true'], dialog[open], [data-eyeline-overlay='1']"))) as HTMLElement[]).filter((el) => {
      const style = getComputedStyle(el);
      const rect = el.getBoundingClientRect();
      return style.display !== "none" && style.visibility !== "hidden" && rect.width > 40 && rect.height > 40;
    });
    return dialogs.length > 0;
  });
  if (stillOpen) {
    findings.push({
      selector: opened.selector,
      bbox: opened.bbox,
      principle_id: "a11y.modal-escape",
      severity: "major",
      evidence: "Escape did not close the open dialog/menu.",
    });
  }

  await page.evaluate(() => {
    document.querySelector("[data-eyeline-trigger]")?.removeAttribute("data-eyeline-trigger");
    document.querySelector("[data-eyeline-overlay]")?.removeAttribute("data-eyeline-overlay");
  });
  return findings;
}

function dedupeDrafts(findings: InteractiveDraft[]): InteractiveDraft[] {
  const seen = new Set<string>();
  const out: InteractiveDraft[] = [];
  for (const finding of findings) {
    const key = `${finding.principle_id}|${finding.selector}|${finding.evidence}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(finding);
  }
  return out;
}
