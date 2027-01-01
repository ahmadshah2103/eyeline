import type { Page } from "playwright";
import type { NavTrigger, ScreenCapture } from "./types.js";

export async function captureScreen(page: Page): Promise<ScreenCapture> {
  return page.evaluate(() => {
    const textOf = (el: Element | null): string => (el?.textContent ?? "").replace(/\s+/g, " ").trim();
    const visible = (el: Element): boolean => {
      const style = getComputedStyle(el);
      const rect = el.getBoundingClientRect();
      return style.display !== "none" && style.visibility !== "hidden" && rect.width >= 4 && rect.height >= 4;
    };
    const cssPath = (el: Element): string => {
      if (el.id) return `#${CSS.escape(el.id)}`;
      const parts: string[] = [];
      let current: Element | null = el;
      while (current && current.nodeType === 1 && parts.length < 6) {
        const tag = current.tagName.toLowerCase();
        const parent: Element | null = current.parentElement;
        if (!parent) {
          parts.unshift(tag);
          break;
        }
        const siblings = Array.from(parent.children).filter((child) => child.tagName === current!.tagName);
        const index = siblings.indexOf(current) + 1;
        parts.unshift(siblings.length > 1 ? `${tag}:nth-of-type(${index})` : tag);
        current = parent;
      }
      return parts.join(" > ");
    };

    const h1El = document.querySelector("h1");
    const h1Style = h1El ? getComputedStyle(h1El) : null;
    const dialog = document.querySelector<HTMLElement>("[role='dialog'], dialog[open]");
    const dialogTitle = dialog
      ? textOf(dialog.querySelector("h1, h2, [id$='title'], .dialog-title")) || dialog.getAttribute("aria-label") || "Dialog"
      : null;
    const selectedTab = textOf(document.querySelector("[role='tab'][aria-selected='true'], [role='tab'].is-selected"));
    const activeNavEl =
      document.querySelector("[aria-current='page'], [aria-current='true'], [aria-current='location']") ??
      document.querySelector("nav .is-selected, aside .is-selected, [role='navigation'] .is-selected, nav .active, aside .active, [aria-selected='true']") ??
      Array.from(document.querySelectorAll<HTMLAnchorElement>("nav a[href], aside a[href], [role='navigation'] a[href]")).find((el) => {
        try {
          const next = new URL(el.href, location.href);
          return next.pathname === location.pathname && next.origin === location.origin;
        } catch {
          return false;
        }
      }) ??
      null;
    const breadcrumb = Boolean(
      document.querySelector("nav[aria-label*='breadcrumb' i], [aria-label*='breadcrumb' i], .breadcrumb, .breadcrumbs, ol.breadcrumb"),
    );
    const backControl = Array.from(document.querySelectorAll<HTMLElement>("a, button, [role='button']")).some((el) => {
      if (!visible(el)) return false;
      const label = `${el.getAttribute("aria-label") ?? ""} ${textOf(el)}`.trim();
      return /^(back|go back|return|previous)\b/i.test(label) || /^(done|close)$/i.test(label);
    });

    const landmarks = Array.from(document.querySelectorAll("header, nav, main, aside, footer, [role='banner'], [role='navigation'], [role='main']"))
      .filter(visible)
      .slice(0, 8)
      .map((el) => ({
        role: el.getAttribute("role") || el.tagName.toLowerCase(),
        label: el.getAttribute("aria-label") || textOf(el).slice(0, 48) || el.tagName.toLowerCase(),
      }));

    const actions = Array.from(document.querySelectorAll<HTMLElement>("button, a[href], [role='button']"))
      .filter(visible)
      .slice(0, 24)
      .map((el) => {
        const style = getComputedStyle(el);
        const size = Number.parseFloat(style.fontSize) || 0;
        const weight = Number.parseInt(style.fontWeight, 10) || 400;
        return {
          label: (el.getAttribute("aria-label") || textOf(el)).slice(0, 60),
          selector: cssPath(el),
          role: el.getAttribute("role") || (el.tagName === "A" ? "link" : "button"),
          prominence: size * (weight / 400),
        };
      })
      .filter((action) => action.label);

    const primary = [...actions].sort((a, b) => b.prominence - a.prominence)[0] ?? null;
    const navItems = Array.from(document.querySelectorAll<HTMLElement>("nav a, nav button, aside a, aside button, [role='navigation'] a, [role='tab']")).filter(
      visible,
    );
    let navChromeWeight = 0;
    let navChromeSize = 0;
    for (const item of navItems.slice(0, 20)) {
      const style = getComputedStyle(item);
      const size = Number.parseFloat(style.fontSize) || 0;
      const weight = Number.parseInt(style.fontWeight, 10) || 400;
      navChromeWeight = Math.max(navChromeWeight, size * (weight / 400));
      navChromeSize = Math.max(navChromeSize, size);
    }

    const active = document.activeElement;
    return {
      url: location.href,
      title: document.title,
      h1: textOf(h1El) || null,
      h1Size: h1Style ? Number.parseFloat(h1Style.fontSize) || null : null,
      h1Weight: h1Style ? Number.parseInt(h1Style.fontWeight, 10) || null : null,
      dialogTitle,
      selectedTab: selectedTab || null,
      activeNav: textOf(activeNavEl) || null,
      landmarks,
      primaryActions: actions.slice(0, 8).map(({ label, selector, role }) => ({ label, selector, role })),
      primaryCtaLabel: primary?.label ?? null,
      primaryCtaProminence: primary?.prominence ?? null,
      navChromeWeight: navChromeWeight || null,
      navChromeSize: navChromeSize || null,
      breadcrumb,
      backControl,
      focusTag: active && active !== document.body && active !== document.documentElement ? active.tagName.toLowerCase() : null,
      focusName: active && active !== document.body ? textOf(active).slice(0, 48) || active.getAttribute("aria-label") : null,
    };
  });
}

export async function discoverTriggers(page: Page, limit: number): Promise<NavTrigger[]> {
  return page.evaluate((max) => {
    const textOf = (el: Element | null): string => (el?.textContent ?? "").replace(/\s+/g, " ").trim();
    const visible = (el: Element): boolean => {
      const style = getComputedStyle(el);
      const rect = el.getBoundingClientRect();
      return style.display !== "none" && style.visibility !== "hidden" && Number(style.opacity) !== 0 && rect.width >= 8 && rect.height >= 8;
    };
    const cssPath = (el: Element): string => {
      if (el.id) return `#${CSS.escape(el.id)}`;
      const parts: string[] = [];
      let current: Element | null = el;
      while (current && current.nodeType === 1 && parts.length < 6) {
        const tag = current.tagName.toLowerCase();
        const parent: Element | null = current.parentElement;
        if (!parent) {
          parts.unshift(tag);
          break;
        }
        const siblings = Array.from(parent.children).filter((child) => child.tagName === current!.tagName);
        const index = siblings.indexOf(current) + 1;
        parts.unshift(siblings.length > 1 ? `${tag}:nth-of-type(${index})` : tag);
        current = parent;
      }
      return parts.join(" > ");
    };
    const skipLabel = (label: string): boolean =>
      /^(back|go back|return|previous|done|close|cancel|dismiss|save|show|hide|delete|remove|logout|sign out|sign in|log in|light theme|dark theme|start|stop|continue|restart engine|approve|deny)\b/i.test(
        label,
      );

    const dialog = document.querySelector("[role='dialog'], dialog[open]");
    const root = dialog ?? document;
    const deep = (window as unknown as { __eyelineDeep?: { queryAllDeep: (selector: string, root?: ParentNode) => Element[] } }).__eyelineDeep;
    const candidates = ((deep
      ? deep.queryAllDeep("a[href], button, [role='tab'], [role='link'], [role='menuitem'], .sidebar-project, .sidebar-nav-item, .engine-pill", root)
      : Array.from(root.querySelectorAll("a[href], button, [role='tab'], [role='link'], [role='menuitem'], .sidebar-project, .sidebar-nav-item, .engine-pill"))) as HTMLElement[]);
    const seen = new Set<string>();
    const triggers: Array<{ label: string; selector: string; role: string | null; rank: number }> = [];

    for (const el of candidates) {
      if (!visible(el)) continue;
      if (el.hasAttribute("disabled") || el.getAttribute("aria-disabled") === "true") continue;
      if (el.getAttribute("aria-haspopup") || el.hasAttribute("aria-expanded")) continue;
      const named = el.querySelector(".sidebar-project-name, [data-nav-label]");
      const label = (el.getAttribute("aria-label") || textOf(named) || textOf(el)).replace(/\s+/g, " ").trim().slice(0, 72);
      if (!label || skipLabel(label)) continue;
      if (el instanceof HTMLAnchorElement) {
        const href = el.getAttribute("href") ?? "";
        if (!href || href.startsWith("mailto:") || href.startsWith("tel:") || href.startsWith("javascript:")) continue;
        try {
          const next = new URL(el.href, location.href);
          if (location.protocol !== "file:" && next.origin !== location.origin) continue;
          if (next.href === location.href && !el.getAttribute("href")?.startsWith("#")) continue;
        } catch {
          continue;
        }
      }
      const selector = cssPath(el);
      if (seen.has(selector)) continue;
      seen.add(selector);
      const inNav = Boolean(el.closest("nav, aside, [role='navigation'], [role='tablist'], header"));
      const role = el.getAttribute("role") || (el.tagName === "A" ? "link" : el.tagName === "BUTTON" ? "button" : null);
      const linkBoost = el instanceof HTMLAnchorElement && Boolean(el.getAttribute("href")) ? 0 : 2;
      triggers.push({
        label,
        selector,
        role,
        rank: (inNav ? 0 : 3) + (el.getAttribute("role") === "tab" ? 0 : 1) + linkBoost,
      });
    }

    return triggers
      .sort((a, b) => a.rank - b.rank)
      .slice(0, max)
      .map(({ label, selector, role }) => ({ label, selector, role }));
  }, limit);
}

export async function clickTrigger(page: Page, selector: string, timeoutMs: number): Promise<void> {
  const target = page.locator(selector).first();
  try {
    await target.click({ timeout: Math.min(timeoutMs, 4000) });
  } catch {
    await target.evaluate((el) => {
      if (el instanceof HTMLElement) el.click();
    }, undefined, { timeout: 2000 }).catch(() => undefined);
  }
  await page.waitForLoadState("domcontentloaded").catch(() => undefined);
  await page.waitForTimeout(220);
}
