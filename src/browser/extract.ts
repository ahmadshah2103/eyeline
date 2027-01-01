import { createRequire } from "node:module";
import type { Page } from "playwright";
import type { ExtractedNode, ExtractedRegion, PageArchetype, PageSnapshot } from "../types.js";

const require = createRequire(import.meta.url);
const INTERESTING_NODE_CAP = 1800;

const INTERSTITIAL_RE =
  /unknown error|access denied|captcha|wikimedia error|something went wrong|error page|pardon our interruption|checking your browser|splashui\/challenge|just a moment|blocked by network security|attention required/i;

function isNavigationError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return /execution context was destroyed|navigation|target closed/i.test(message);
}

async function evaluateWithRetry<T>(page: Page, fn: () => T | Promise<T>): Promise<T>;
async function evaluateWithRetry<T, A>(page: Page, fn: (arg: A) => T | Promise<T>, arg: A): Promise<T>;
async function evaluateWithRetry<T>(page: Page, fn: (...args: never[]) => T | Promise<T>, arg?: unknown): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      return arg === undefined
        ? await page.evaluate(fn as () => T | Promise<T>)
        : await page.evaluate(fn as (value: unknown) => T | Promise<T>, arg);
    } catch (error) {
      lastError = error;
      if (!isNavigationError(error) || attempt === 2) throw error;
      await page.waitForLoadState("domcontentloaded").catch(() => undefined);
      await page.waitForTimeout(280);
    }
  }
  throw lastError;
}

async function waitOutInterstitial(page: Page, timeoutMs = 12_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (!(await looksBlockedOrEmpty(page))) return;
    await page.waitForTimeout(350);
  }
}

export async function loadTarget(page: Page, href: string, timeoutMs: number): Promise<number> {
  const started = Date.now();
  await page.goto(href, { waitUntil: "domcontentloaded", timeout: timeoutMs });
  await settlePage(page);
  if (await looksBlockedOrEmpty(page)) {
    await page.waitForTimeout(900);
    await page.reload({ waitUntil: "domcontentloaded", timeout: timeoutMs }).catch(() => undefined);
    await waitOutInterstitial(page);
    await settlePage(page);
  }
  if (await looksBlockedOrEmpty(page)) {
    await waitOutInterstitial(page);
    await settlePage(page);
  }
  if (await looksBlockedOrEmpty(page)) {
    const title = await page.title().catch(() => "");
    throw new Error(`Page stayed on an interstitial or block screen (${title || page.url()}).`);
  }
  return Date.now() - started;
}

async function looksBlockedOrEmpty(page: Page): Promise<boolean> {
  const title = await page.title().catch(() => "");
  const bodyText = await page.locator("body").innerText({ timeout: 1500 }).catch(() => "");
  const nodeCount = await evaluateWithRetry(page, () => document.querySelectorAll("*").length).catch(() => 0);
  return nodeCount < 8 || INTERSTITIAL_RE.test(`${title} ${page.url()} ${bodyText.slice(0, 240)}`);
}

async function settlePage(page: Page): Promise<void> {
  await evaluateWithRetry(page, async () => {
    const timeout = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
    if (document.fonts?.ready) {
      await Promise.race([document.fonts.ready, timeout(400)]);
    }
    const images = Array.from(document.images).slice(0, 32);
    await Promise.race([
      Promise.all(
        images.map((img) =>
          img.complete
            ? Promise.resolve()
            : new Promise((resolve) => {
                img.addEventListener("load", resolve, { once: true });
                img.addEventListener("error", resolve, { once: true });
              }),
        ),
      ),
      timeout(1000),
    ]);
    const animations = typeof document.getAnimations === "function" ? document.getAnimations() : [];
    if (animations.length > 0) {
      await Promise.race([
        Promise.all(animations.slice(0, 24).map((animation) => animation.finished.catch(() => undefined))),
        timeout(900),
      ]);
    }
    await timeout(220);
  });
}

export async function extractSnapshot(page: Page): Promise<PageSnapshot> {
  const started = Date.now();
  const snapshot = await evaluateWithRetry(page, extractInPage, INTERESTING_NODE_CAP);
  snapshot.extractMs = Date.now() - started;
  return snapshot;
}

export async function runAxe(page: Page): Promise<{ violationCount: number; contrastSelectors: string[] }> {
  try {
    const axePath = require.resolve("axe-core/axe.min.js");
    await page.addScriptTag({ path: axePath });
    const result = await page.evaluate(async () => {
      const axe = (window as unknown as { axe?: { run: (ctx: Document, opts: unknown) => Promise<{ violations: Array<{ id: string; nodes: Array<{ target: string[] }> }> }> } }).axe;
      if (!axe) return { violationCount: 0, contrastSelectors: [] as string[] };
      const run = await Promise.race([
        axe.run(document, {
          runOnly: { type: "rule", values: ["color-contrast", "target-size", "link-name", "button-name"] },
          resultTypes: ["violations"],
        }),
        new Promise<null>((resolve) => setTimeout(() => resolve(null), 2500)),
      ]);
      if (!run) return { violationCount: 0, contrastSelectors: [] as string[] };
      const contrastSelectors = run.violations
        .filter((violation) => violation.id === "color-contrast")
        .flatMap((violation) => violation.nodes.map((node) => node.target[0]).filter((value): value is string => Boolean(value)));
      return { violationCount: run.violations.length, contrastSelectors };
    });
    return result;
  } catch {
    return { violationCount: 0, contrastSelectors: [] };
  }
}

function extractInPage(interestingCap: number): PageSnapshot {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const doc = document.documentElement;
  const body = document.body;

  const colorProbe = (() => {
    const canvas = document.createElement("canvas");
    canvas.width = 1;
    canvas.height = 1;
    return canvas.getContext("2d", { willReadFrequently: true });
  })();

  const parseColor = (input: string): { r: number; g: number; b: number; a: number } | null => {
    if (!input) return null;
    const value = input.trim().toLowerCase();
    if (!value || value === "transparent" || value === "rgba(0, 0, 0, 0)") return { r: 0, g: 0, b: 0, a: 0 };
    const rgb = value.match(/rgba?\(\s*([-\d.]+)\s*[, ]\s*([-\d.]+)\s*[, ]\s*([-\d.]+)(?:\s*[,/]\s*([-\d.]+%?))?\s*\)/);
    if (rgb) {
      const alphaRaw = rgb[4];
      const a = alphaRaw === undefined ? 1 : alphaRaw.endsWith("%") ? Number(alphaRaw.slice(0, -1)) / 100 : Number(alphaRaw);
      return { r: Number(rgb[1]), g: Number(rgb[2]), b: Number(rgb[3]), a };
    }
    if (!colorProbe) return null;
    colorProbe.clearRect(0, 0, 1, 1);
    colorProbe.fillStyle = "#010203";
    colorProbe.fillStyle = input;
    if (colorProbe.fillStyle === "#010203" && value !== "#010203" && value !== "rgb(1, 2, 3)") return null;
    colorProbe.fillRect(0, 0, 1, 1);
    const pixel = colorProbe.getImageData(0, 0, 1, 1).data;
    return { r: pixel[0] ?? 0, g: pixel[1] ?? 0, b: pixel[2] ?? 0, a: (pixel[3] ?? 255) / 255 };
  };

  const composite = (
    fg: { r: number; g: number; b: number; a: number },
    bg: { r: number; g: number; b: number; a: number },
  ) => {
    const a = fg.a + bg.a * (1 - fg.a);
    if (a === 0) return { r: 255, g: 255, b: 255, a: 1 };
    return {
      r: Math.round((fg.r * fg.a + bg.r * bg.a * (1 - fg.a)) / a),
      g: Math.round((fg.g * fg.a + bg.g * bg.a * (1 - fg.a)) / a),
      b: Math.round((fg.b * fg.a + bg.b * bg.a * (1 - fg.a)) / a),
      a,
    };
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

  const rgbToHsl = (r: number, g: number, b: number) => {
    const rn = r / 255;
    const gn = g / 255;
    const bn = b / 255;
    const max = Math.max(rn, gn, bn);
    const min = Math.min(rn, gn, bn);
    const l = (max + min) / 2;
    const d = max - min;
    if (d === 0) return { h: 0, s: 0, l };
    const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    let h: number;
    if (max === rn) h = ((gn - bn) / d + (gn < bn ? 6 : 0)) * 60;
    else if (max === gn) h = ((bn - rn) / d + 2) * 60;
    else h = ((rn - gn) / d + 4) * 60;
    return { h, s, l };
  };

  const parentEl = (node: Element | null): Element | null => {
    if (!node) return null;
    if (node.parentElement) return node.parentElement;
    const root = node.getRootNode();
    return root instanceof ShadowRoot ? root.host : null;
  };

  const styleCache = new WeakMap<Element, CSSStyleDeclaration>();
  const rectCache = new WeakMap<Element, DOMRect>();
  const styleOf = (el: Element): CSSStyleDeclaration => {
    const cached = styleCache.get(el);
    if (cached) return cached;
    const style = getComputedStyle(el);
    styleCache.set(el, style);
    return style;
  };
  const rectOf = (el: Element): DOMRect => {
    const cached = rectCache.get(el);
    if (cached) return cached;
    const rect = el.getBoundingClientRect();
    rectCache.set(el, rect);
    return rect;
  };

  const containsDeep = (ancestor: Element, node: Element): boolean => {
    let current: Element | null = node;
    while (current) {
      if (current === ancestor) return true;
      current = parentEl(current);
    }
    return false;
  };

  const pathCache = new WeakMap<Element, string>();
  const cssPath = (el: Element): string => {
    const cachedPath = pathCache.get(el);
    if (cachedPath) return cachedPath;
    const path = cssPathUncached(el);
    pathCache.set(el, path);
    return path;
  };
  const cssPathUncached = (el: Element): string => {
    if (el.id) return `#${CSS.escape(el.id)}`;
    const testId = el.getAttribute("data-testid");
    if (testId) return `[data-testid="${testId.replace(/"/g, '\\"')}"]`;
    const parts: string[] = [];
    let node: Element | null = el;
    while (node && node.nodeType === 1 && parts.length < 8) {
      let part = node.tagName.toLowerCase();
      const parent = parentEl(node);
      if (node.id) {
        parts.unshift(`#${CSS.escape(node.id)}`);
        break;
      }
      const siblingRoot = node.parentNode;
      if (siblingRoot && "children" in siblingRoot) {
        const current = node;
        const same = Array.from((siblingRoot as ParentNode).children).filter((child) => child.tagName === current.tagName);
        if (same.length > 1) part += `:nth-of-type(${same.indexOf(current) + 1})`;
      } else if (parent) {
        const current = node;
        const same = Array.from(parent.children).filter((child) => child.tagName === current.tagName);
        if (same.length > 1) part += `:nth-of-type(${same.indexOf(current) + 1})`;
      }
      parts.unshift(part);
      node = parent;
    }
    return parts.join(" > ");
  };

  const classBlob = (el: Element): string => {
    const className = typeof el.className === "string" ? el.className : el.getAttribute("class") ?? "";
    return `${className} ${el.id} ${el.getAttribute("aria-label") ?? ""} ${el.getAttribute("data-testid") ?? ""}`.toLowerCase();
  };

  const collectElements = (): { elements: Element[]; shadowRootCount: number; domNodeCount: number } => {
    const elements: Element[] = [];
    let shadowRootCount = 0;
    const walkNode = (el: Element) => {
      elements.push(el);
      const style = styleOf(el);
      const collapsed = style.display === "none";
      if (el.shadowRoot) {
        shadowRootCount += 1;
        if (!collapsed && style.visibility !== "hidden") {
          const hostRect = rectOf(el);
          if (!(hostRect.width < 1 && hostRect.height < 1)) {
            for (const child of Array.from(el.shadowRoot.children)) walkNode(child);
          }
        }
      }
      if (collapsed) return;
      for (const child of Array.from(el.children)) walkNode(child);
    };
    if (document.documentElement) walkNode(document.documentElement);
    return { elements, shadowRootCount, domNodeCount: elements.length };
  };

  const ancestorOpacity = (el: Element): number => {
    let opacity = 1;
    let current: Element | null = el;
    while (current) {
      opacity *= Number(styleOf(current).opacity);
      if (opacity === 0) return 0;
      current = parentEl(current);
    }
    return opacity;
  };

  const hiddenToken = (el: Element): boolean => {
    const blob = `${classBlob(el)} ${el.getAttribute("data-test-id") ?? ""}`.toLowerCase();
    return /(^|[\s_-])(sr-only|visually-hidden|visuallyhidden|screen-reader|screenreader|skip-link|skipnav)([\s_-]|$)/.test(blob);
  };

  const hiddenSelfCache = new WeakMap<Element, boolean>();
  const hiddenCache = new WeakMap<Element, boolean>();
  const visuallyHiddenSelf = (el: Element, style: CSSStyleDeclaration, rect: DOMRect): boolean => {
    const cached = hiddenSelfCache.get(el);
    if (cached !== undefined) return cached;
    let hidden = false;
    if (hiddenToken(el)) hidden = true;
    else if (el.hasAttribute("inert")) hidden = true;
    else if (el.getAttribute("aria-hidden") === "true" && (rect.width <= 1 || rect.height <= 1 || ancestorOpacity(el) === 0)) hidden = true;
    else if (style.clip === "rect(0px, 0px, 0px, 0px)" || style.clip === "rect(0px 0px 0px 0px)") hidden = true;
    else if (style.clipPath && style.clipPath !== "none" && /(inset\(\s*(50|100)%|circle\(\s*0)/.test(style.clipPath)) hidden = true;
    else if ((rect.width <= 1 || rect.height <= 1) && (style.overflow === "hidden" || style.overflowX === "hidden" || style.position === "absolute" || style.position === "fixed")) {
      hidden = true;
    } else if (ancestorOpacity(el) === 0) hidden = true;
    else if (rect.height <= 4) {
      const name = (el.textContent || "").replace(/\s+/g, " ").trim().toLowerCase();
      hidden = name === "skip to content" || name === "jump to content" || name === "skip to main content";
    }
    hiddenSelfCache.set(el, hidden);
    return hidden;
  };

  const visuallyHidden = (el: Element, style: CSSStyleDeclaration, rect: DOMRect): boolean => {
    const cached = hiddenCache.get(el);
    if (cached !== undefined) return cached;
    let hidden = visuallyHiddenSelf(el, style, rect);
    let current = parentEl(el);
    while (!hidden && current) {
      const parentCached = hiddenCache.get(current);
      if (parentCached !== undefined) {
        hidden = parentCached;
        break;
      }
      const parentStyle = styleOf(current);
      const parentRect = rectOf(current);
      if (visuallyHiddenSelf(current, parentStyle, parentRect)) hidden = true;
      current = parentEl(current);
    }
    hiddenCache.set(el, hidden);
    return hidden;
  };

  const clippedByOverflowAncestor = (el: Element, rect: DOMRect): boolean => {
    let current = parentEl(el);
    while (current) {
      const style = styleOf(current);
      const overflow = `${style.overflow} ${style.overflowX} ${style.overflowY}`;
      if (/(hidden|clip|scroll|auto)/.test(overflow)) {
        const box = rectOf(current);
        const outside = rect.right <= box.left + 1 || rect.left >= box.right - 1 || rect.bottom <= box.top + 1 || rect.top >= box.bottom - 1;
        if (outside) return true;
      }
      current = parentEl(current);
    }
    return false;
  };

  const mediaBoxes = Array.from(document.querySelectorAll("img, video, canvas"))
    .slice(0, 24)
    .map((item) => ({ el: item, box: rectOf(item) }))
    .filter((item) => item.box.width > 48 && item.box.height > 48);

  const mediaOverlaps = (el: Element, rect: DOMRect): boolean => {
    for (const media of mediaBoxes) {
      if (containsDeep(el, media.el) || media.el === el) continue;
      const box = media.box;
      const overlap = !(rect.right < box.left || rect.left > box.right || rect.bottom < box.top || rect.top > box.bottom);
      if (!overlap) continue;
      const overlapW = Math.min(rect.right, box.right) - Math.max(rect.left, box.left);
      const overlapH = Math.min(rect.bottom, box.bottom) - Math.max(rect.top, box.top);
      if (overlapW * overlapH >= Math.min(Math.max(rect.width * rect.height, 1), 800) * 0.35) return true;
    }
    return false;
  };

  const backgroundUncertain = (el: Element, rect: DOMRect): boolean => {
    if (mediaOverlaps(el, rect)) return true;
    let current: Element | null = el;
    while (current) {
      const style = styleOf(current);
      const bg = parseColor(style.backgroundColor);
      const clip = `${style.backgroundClip} ${(style as CSSStyleDeclaration & { webkitBackgroundClip?: string }).webkitBackgroundClip ?? ""}`;
      if (clip.includes("text")) return true;
      if (style.mixBlendMode && style.mixBlendMode !== "normal") return true;
      if (style.filter && style.filter !== "none") return true;
      if (style.backdropFilter && style.backdropFilter !== "none") return true;
      if (current.tagName === "VIDEO" || current.tagName === "CANVAS") return true;
      if (style.backgroundImage && style.backgroundImage !== "none") return true;
      if (bg && bg.a >= 0.94) return false;
      current = parentEl(current);
    }
    return false;
  };

  const effectiveBackground = (el: Element): { r: number; g: number; b: number; a: number } => {
    let bg = { r: 255, g: 255, b: 255, a: 1 };
    const chain: Element[] = [];
    let current: Element | null = el;
    while (current) {
      chain.push(current);
      current = parentEl(current);
    }
    for (let i = chain.length - 1; i >= 0; i -= 1) {
      const style = styleOf(chain[i]!);
      const color = parseColor(style.backgroundColor);
      const opacity = Number(style.opacity);
      if (color && color.a > 0) {
        bg = composite({ ...color, a: color.a * (Number.isFinite(opacity) ? opacity : 1) }, bg);
      }
    }
    return bg;
  };

  const isNativeControl = (el: Element): boolean => {
    const tag = el.tagName.toLowerCase();
    if (tag === "a") {
      if ((el as HTMLAnchorElement).href) return true;
      return styleOf(el).cursor === "pointer";
    }
    if (["button", "input", "select", "textarea", "summary"].includes(tag)) {
      if (tag === "input" && (el as HTMLInputElement).type === "hidden") return false;
      return true;
    }
    return false;
  };

  const isInteractive = (el: Element): boolean => {
    if (styleOf(el).pointerEvents === "none") return false;
    if (isNativeControl(el)) return true;
    const ancestorControl = parentEl(el)?.closest("a, button, summary, [role='button'], [role='link']");
    if (ancestorControl && ancestorControl !== el) return false;
    const role = el.getAttribute("role");
    if (role && ["button", "link", "tab", "menuitem", "checkbox", "switch", "radio"].includes(role)) return true;
    const tabIndex = el.getAttribute("tabindex");
    return tabIndex !== null && tabIndex !== "-1";
  };

  const isPrimaryControl = (el: Element, style: CSSStyleDeclaration): boolean => {
    const tag = el.tagName.toLowerCase();
    if (["button", "input", "select", "textarea", "summary"].includes(tag)) return true;
    const role = el.getAttribute("role");
    if (role && ["button", "checkbox", "switch", "radio", "tab"].includes(role)) return true;
    if (tag !== "a" && role !== "link") return false;
    const bg = parseColor(style.backgroundColor);
    const bordered = style.borderTopStyle !== "none" && Number.parseFloat(style.borderTopWidth) > 0;
    return Boolean((bg && bg.a >= 0.04) || bordered);
  };

  const decorativeCache = new WeakMap<Element, boolean>();
  const clusterCache = new WeakMap<Element, boolean>();
  const isDecorativePreview = (el: Element): boolean => {
    const cached = decorativeCache.get(el);
    if (cached !== undefined) return cached;
    let current: Element | null = el;
    while (current) {
      const blob = classBlob(current);
      if (/(illustration|preview|mock-?ui|screenshot|product-shot|demo-ui|carousel-item|badge|chip|avatar)/.test(blob)) {
        decorativeCache.set(el, true);
        return true;
      }
      current = parentEl(current);
    }
    const host = el.closest("section, figure, article, [role='img']");
    if (!host) {
      decorativeCache.set(el, false);
      return false;
    }
    const clustered = clusterCache.get(host);
    if (clustered !== undefined) {
      decorativeCache.set(el, clustered);
      return clustered;
    }
    const controls = Array.from(host.querySelectorAll("a, button, [role='button']")).slice(0, 24);
    let decorative = false;
    if (controls.length >= 6) {
      const heights = controls.map((item) => rectOf(item).height).filter((value) => value > 0).sort((a, b) => a - b);
      const fonts = controls.map((item) => Number.parseFloat(styleOf(item).fontSize) || 16).sort((a, b) => a - b);
      const medianH = heights[Math.floor(heights.length / 2)] ?? 44;
      const medianF = fonts[Math.floor(fonts.length / 2)] ?? 16;
      decorative = medianH <= 24 && medianF <= 11;
    }
    clusterCache.set(host, decorative);
    decorativeCache.set(el, decorative);
    return decorative;
  };

  const paintBuried = (el: Element, rect: DOMRect): boolean => {
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + Math.min(Math.max(rect.height / 2, 4), 18);
    if (cx < 0 || cy < 0 || cx > vw || cy > vh) return false;
    const stack = document.elementsFromPoint(cx, cy);
    for (const top of stack) {
      if (!(top instanceof Element)) continue;
      if (top === el || containsDeep(el, top)) return false;
      if (containsDeep(top, el)) continue;
      return true;
    }
    return false;
  };

  const isInlineLink = (el: Element, style: CSSStyleDeclaration): boolean => {
    if (el.tagName !== "A") return false;
    const own = (el.textContent || "").replace(/\s+/g, " ").trim();
    if (el.closest("sup") || /^\[\d+\]$/.test(own) || el.closest(".reference, .mw-cite-backlink, sup.reference")) return true;
    if (style.display !== "inline" && style.display !== "inline-block") return false;
    const parent = parentEl(el);
    if (!parent) return false;
    const parentText = (parent.textContent || "").replace(/\s+/g, " ").trim();
    return parentText.length > own.length + 8;
  };

  const accessibleName = (el: Element): string => {
    const aria = el.getAttribute("aria-label") || el.getAttribute("title") || el.getAttribute("alt");
    if (aria) return aria.trim().slice(0, 80);
    const text = (el.textContent || "").replace(/\s+/g, " ").trim();
    return text.slice(0, 80);
  };

  const overlayRoot = (el: Element): Element | null => {
    let current: Element | null = el;
    while (current) {
      const style = styleOf(current);
      const blob = `${classBlob(current)} ${current.getAttribute("role") ?? ""}`.toLowerCase();
      const consent = /(cookie|consent|gdpr|privacy-banner|cmp-)/.test(blob);
      if (style.position === "fixed" || style.position === "sticky" || consent || current.getAttribute("role") === "dialog") {
        return current;
      }
      current = parentEl(current);
    }
    return null;
  };

  const modalOpen = document.querySelector("[aria-modal='true'], dialog[open]");
  const hitOcclusion = (el: Element, rect: DOMRect): { occluded: boolean; occludedBy: string | null } => {
    const fragments = Array.from(el.getClientRects()).filter((box) => box.width >= 2 && box.height >= 2);
    const boxes = fragments.length > 1 ? fragments : [rect];
    let overlayHit: string | null = null;
    let sawOpenPoint = false;
    for (const box of boxes) {
      const x = box.left + box.width / 2;
      const y = box.top + box.height / 2;
      if (x < 0 || y < 0 || x > vw || y > vh) continue;
      const stack = document.elementsFromPoint(x, y);
      for (const top of stack) {
        if (!(top instanceof Element)) continue;
        if (top === el || containsDeep(el, top) || containsDeep(top, el)) {
          sawOpenPoint = true;
          break;
        }
        const overlay = overlayRoot(top);
        const modalCover =
          modalOpen &&
          !containsDeep(modalOpen, el) &&
          (top === modalOpen || containsDeep(modalOpen, top) || /(underlay|backdrop|scrim|overlay)/i.test(`${top.className} ${top.id}`));
        if (modalCover) {
          sawOpenPoint = true;
          break;
        }
        if (overlay && overlay !== el && !containsDeep(overlay, el) && !containsDeep(el, overlay)) {
          overlayHit = cssPath(overlay);
        }
        break;
      }
    }
    if (!sawOpenPoint && overlayHit) return { occluded: true, occludedBy: overlayHit };
    return { occluded: false, occludedBy: null };
  };

  const collected = collectElements();
  const hoverRules = collected.domNodeCount > 3500 ? [] : collectHoverRules();
  const header =
    document.querySelector("header, [role='banner']") ??
    collected.elements.find((el) => el.tagName === "HEADER" || el.getAttribute("role") === "banner") ??
    null;
  const nav =
    document.querySelector("nav, [role='navigation']") ??
    collected.elements.find((el) => el.tagName === "NAV" || el.getAttribute("role") === "navigation") ??
    null;
  const main =
    document.querySelector("main, [role='main'], .canvas, #main, [data-main]") ??
    collected.elements.find((el) => el.tagName === "MAIN" || el.getAttribute("role") === "main") ??
    null;

  const nodes: ExtractedNode[] = [];
  const extractedEls = new Map<string, Element>();
  for (const el of collected.elements) {
    if (nodes.length >= interestingCap) break;
    if (["SCRIPT", "STYLE", "LINK", "META", "NOSCRIPT", "PATH", "CIRCLE", "BR", "HEAD", "TEMPLATE"].includes(el.tagName)) continue;
    const style = styleOf(el);
    const rect = rectOf(el);
    if (rect.width < 1 || rect.height < 1) continue;
    if (style.display === "none" || style.visibility === "hidden") continue;
    if (rect.bottom < 0 || rect.right < 0 || rect.top > vh || rect.left > vw) continue;

    const text = visibleTextOf(el);
    const directText = Array.from(el.childNodes)
      .filter((node) => node.nodeType === Node.TEXT_NODE)
      .map((node) => node.textContent || "")
      .join("")
      .replace(/\s+/g, " ")
      .trim();
    const interactive = isInteractive(el);
    const heading = /^H[1-6]$/.test(el.tagName);
    const borderedContainer =
      ((Number.parseFloat(style.borderTopWidth) || 0) >= 0.5 && style.borderTopStyle !== "none") ||
      (style.boxShadow && style.boxShadow !== "none");
    const overflowY = style.overflowY;
    const nestedScroll = (overflowY === "auto" || overflowY === "scroll") && el.scrollHeight > el.clientHeight + 24;
    const interesting =
      interactive ||
      heading ||
      el.tagName === "IMG" ||
      Boolean(directText) ||
      ["HEADER", "NAV", "MAIN", "ASIDE", "FOOTER", "SECTION", "ARTICLE", "FIGURE"].includes(el.tagName) ||
      (Boolean(borderedContainer) && rect.width >= 96 && rect.height >= 40) ||
      nestedScroll ||
      (collected.domNodeCount <= 3500 && style.cursor === "pointer" && rect.width >= 180 && rect.height >= 40);
    if (!interesting) continue;
    if (visuallyHidden(el, style, rect)) continue;
    if (clippedByOverflowAncestor(el, rect)) continue;

    const bg = effectiveBackground(el);
    const fgRaw = parseColor(style.color) ?? { r: 0, g: 0, b: 0, a: 1 };
    const opacity = ancestorOpacity(el);
    const fg = { ...fgRaw, a: fgRaw.a };
    const painted = composite(fg, bg);
    const bgPaint = parseColor(style.backgroundColor);
    const sample = bgPaint && bgPaint.a > 0.4 ? composite(bgPaint, bg) : painted;
    const hsl = rgbToHsl(sample.r, sample.g, sample.b);
    const overflowX = style.overflowX;
    const lineClamp = style.webkitLineClamp || style.getPropertyValue("-webkit-line-clamp") || style.getPropertyValue("line-clamp");
    const intentionalClamp = Boolean(lineClamp && lineClamp !== "none" && lineClamp !== "0");
    const clippedText =
      Boolean(directText) &&
      !intentionalClamp &&
      rect.height > 8 &&
      rect.width > 8 &&
      ((el.scrollWidth > el.clientWidth + 1 && (overflowX === "hidden" || overflowX === "clip" || style.textOverflow === "ellipsis")) ||
        (el.scrollHeight > el.clientHeight + 1 && (overflowY === "hidden" || overflowY === "clip")));
    const overflowing = el.scrollWidth > el.clientWidth + 2 || rect.right > vw + 2;
    const fontSize = Number.parseFloat(style.fontSize) || 16;
    const fontWeight = Number.parseInt(style.fontWeight, 10) || 400;
    const uncertain = backgroundUncertain(el, rect) || opacity < 0.45;
    const visibleText = Boolean(directText) || (interactive && Boolean(text));
    const contrastRatio = visibleText ? Number(contrast(painted, bg).toFixed(2)) : null;
    const zIndex = style.zIndex === "auto" ? 0 : Number.parseInt(style.zIndex, 10) || 0;
    const occlusion = interactive || heading ? hitOcclusion(el, rect) : { occluded: false, occludedBy: null };
    const inlineLink = isInlineLink(el, style);
    const buried = heading && !occlusion.occluded ? paintBuried(el, rect) : false;
    const decorative = isDecorativePreview(el);
    const primaryControl = isPrimaryControl(el, style);
    const inFooter = Boolean(el.closest("footer, [role='contentinfo']"));
    const meaningfulDirectText = Boolean(directText) && !/^[\d.)\-:|/\\→←↑↓•·()[\]]+$/.test(directText);

    nodes.push({
      markHint: nodes.length + 1,
      selector: cssPath(el),
      tag: el.tagName.toLowerCase(),
      role: el.getAttribute("role"),
      id: el.id || null,
      testId: el.getAttribute("data-testid"),
      name: accessibleName(el),
      text: text.slice(0, 160),
      bbox: {
        x: Number(rect.x.toFixed(1)),
        y: Number(rect.y.toFixed(1)),
        width: Number(rect.width.toFixed(1)),
        height: Number(rect.height.toFixed(1)),
      },
      zIndex,
      stacking: style.position !== "static" && style.zIndex !== "auto",
      fontSize,
      fontWeight,
      color: style.color,
      backgroundColor: style.backgroundColor,
      effectiveBackground: `rgb(${bg.r}, ${bg.g}, ${bg.b})`,
      borderColor: style.borderColor,
      opacity,
      overflowX,
      overflowY,
      textOverflow: style.textOverflow,
      boxShadow: style.boxShadow,
      position: style.position,
      display: style.display,
      visibility: style.visibility,
      interactive,
      heading,
      inHeader: Boolean(header && containsDeep(header, el)),
      inNav: Boolean(nav && containsDeep(nav, el)),
      inMain: Boolean(main ? containsDeep(main, el) : !(header && containsDeep(header, el)) && !(nav && containsDeep(nav, el))),
      clippedText,
      overflowing,
      contrastRatio,
      contrastUncertain: uncertain,
      hasDirectText: meaningfulDirectText,
      paintBuried: buried,
      decorative,
      primaryControl,
      disabled: el.hasAttribute("disabled") || el.getAttribute("aria-disabled") === "true",
      behindModal: Boolean(modalOpen && !containsDeep(modalOpen, el)),
      inFooter,
      targetTooSmall: interactive && !inlineLink && (rect.width < 24 || rect.height < 24),
      inlineLink,
      visuallyHidden: false,
      occluded: occlusion.occluded,
      occludedBy: occlusion.occludedBy,
      chroma: hsl.l < 0.08 || hsl.l > 0.94 ? 0 : hsl.s,
      hue: hsl.s < 0.08 ? null : Number(hsl.h.toFixed(1)),
      saturation: Number(hsl.s.toFixed(3)),
      lightness: Number(hsl.l.toFixed(3)),
      parentSelector: parentEl(el) ? cssPath(parentEl(el)!) : null,
      lineHeight: parseLineHeight(style.lineHeight, fontSize),
      marginTop: Number.parseFloat(style.marginTop) || 0,
      marginBottom: Number.parseFloat(style.marginBottom) || 0,
      borderTopWidth: Number.parseFloat(style.borderTopWidth) || 0,
      outlineStyle: style.outlineStyle,
      outlineWidth: Number.parseFloat(style.outlineWidth) || 0,
      borderRadius: parseRadius(style.borderTopLeftRadius, rect),
      paddingTop: Number.parseFloat(style.paddingTop) || 0,
      paddingLeft: Number.parseFloat(style.paddingLeft) || 0,
      paddingRight: Number.parseFloat(style.paddingRight) || 0,
      textAlign: style.textAlign || "start",
      backgroundImage: style.backgroundImage || "none",
      fontVariantNumeric: style.fontVariantNumeric || "normal",
      clientWidth: el.clientWidth || Math.round(rect.width),
      scrollWidth: el.scrollWidth || Math.round(rect.width),
      iconBox: el.tagName === "BUTTON" ? iconBoxOf(el) : null,
      cursor: collected.domNodeCount > 3500 ? "auto" : style.cursor || "auto",
      textDecorationLine: collected.domNodeCount > 3500 ? "none" : style.textDecorationLine || style.textDecoration || "none",
      paddingBottom: collected.domNodeCount > 3500 ? 0 : Number.parseFloat(style.paddingBottom) || 0,
      clientHeight: nestedScroll || overflowY === "auto" || overflowY === "scroll" ? el.clientHeight || Math.round(rect.height) : Math.round(rect.height),
      scrollHeight: nestedScroll || overflowY === "auto" || overflowY === "scroll" ? el.scrollHeight || Math.round(rect.height) : Math.round(rect.height),
      wordCount: collected.domNodeCount > 3500 ? 0 : wordCountOf(text),
      ...measureTextLines(el, collected.domNodeCount <= 3500 && el.tagName === "H1"),
      clickable: interactive || (collected.domNodeCount <= 3500 && style.cursor === "pointer") || el.hasAttribute("onclick"),
      hasChevron: collected.domNodeCount <= 3500 && (interactive || style.cursor === "pointer") ? hasChevronCue(el, text) : false,
      hoverFontWeight: null,
      hoverBorderWidth: null,
      hoverWidthDelta: 0,
      hoverVisualDelta: false,
    });
    if (collected.domNodeCount <= 3500) extractedEls.set(cssPath(el), el);
  }

  applyHoverDeltas(nodes, extractedEls, hoverRules);

  const regionFrom = (el: Element | null, role: ExtractedRegion["role"], label: string): ExtractedRegion | null => {
    if (!el) return null;
    const rect = rectOf(el);
    if (rect.width < 1 || rect.height < 1) return null;
    return {
      selector: cssPath(el),
      role,
      bbox: {
        x: Number(rect.x.toFixed(1)),
        y: Number(rect.y.toFixed(1)),
        width: Number(rect.width.toFixed(1)),
        height: Number(rect.height.toFixed(1)),
      },
      elementCount: el.querySelectorAll("*").length,
      label,
    };
  };

  const regions: ExtractedRegion[] = [];
  const headerRegion = regionFrom(header, "header", "Header");
  const sidebar = document.querySelector("aside, [role='complementary']");
  const navRegion = regionFrom(sidebar ?? nav, sidebar ? "sidebar" : "nav", sidebar ? "Sidebar" : "Navigation");
  const mainRegion = regionFrom(main ?? body, "main", "Main");
  const footerRegion = regionFrom(document.querySelector("footer, [role='contentinfo']"), "footer", "Footer");
  for (const region of [headerRegion, navRegion, mainRegion, footerRegion]) {
    if (region) regions.push(region);
  }

  const headerActions = header
    ? Array.from(header.querySelectorAll("a, button, input, select, [role='button'], [role='link'], [role='tab']")).filter((el) => {
        const rect = rectOf(el);
        const style = styleOf(el);
        return (
          rect.width >= 8 &&
          rect.height >= 8 &&
          style.display !== "none" &&
          style.visibility !== "hidden" &&
          ancestorOpacity(el) > 0 &&
          !visuallyHidden(el, style, rect)
        );
      }).length
    : 0;

  const h1El = document.querySelector("h1");
  const h1 = h1El?.textContent?.replace(/\s+/g, " ").trim() ?? null;
  const h1Size = h1El ? Number.parseFloat(styleOf(h1El).fontSize) || 0 : 0;
  const linkCount = collected.elements.filter((el) => el.tagName === "A" && Boolean((el as HTMLAnchorElement).href)).length;
  const inputCount = collected.elements.filter((el) => ["INPUT", "SELECT", "TEXTAREA"].includes(el.tagName)).length;
  const paragraphs = collected.elements.filter((el) => el.tagName === "P").length;
  let archetypeHint: PageArchetype = "landing";
  const hasArticle = Boolean(document.querySelector("article"));
  if (sidebar && main && linkCount < 40) archetypeHint = "app_dashboard";
  else if (inputCount >= 3 && linkCount < 25) archetypeHint = "form_flow";
  else if (linkCount >= 400 || (hasArticle && linkCount >= 80) || linkCount >= 40) archetypeHint = "dense_reference";
  else if (!hasArticle && h1Size >= 22) archetypeHint = "landing";
  else if (paragraphs >= 6 || hasArticle) archetypeHint = "article_docs";

  return {
    url: location.href,
    title: document.title,
    h1,
    viewport: { width: vw, height: vh },
    documentSize: { width: Math.max(doc.scrollWidth, body?.scrollWidth ?? 0), height: Math.max(doc.scrollHeight, body?.scrollHeight ?? 0) },
    horizontalOverflowPx: Math.max(0, Math.max(doc.scrollWidth, body?.scrollWidth ?? 0) - vw),
    headerActionCount: headerActions,
    nodes,
    regions,
    extractMs: 0,
    domNodeCount: collected.domNodeCount,
    shadowRootCount: collected.shadowRootCount,
    archetypeHint,
    dir: readingDirection(),
    focusVisible: scanFocusVisible(collected.elements),
  };

  function parseLineHeight(raw: string, size: number): number {
    if (!raw || raw === "normal") return Number((size * 1.2).toFixed(2));
    const value = Number.parseFloat(raw);
    return Number.isFinite(value) ? value : Number((size * 1.2).toFixed(2));
  }

  function iconBoxOf(el: Element): ExtractedNode["iconBox"] {
    const icon = el.querySelector("svg, img");
    if (!icon) return null;
    const box = rectOf(icon);
    if (box.width < 8 || box.height < 8 || box.width > 48 || box.height > 48) return null;
    return {
      x: Number(box.x.toFixed(1)),
      y: Number(box.y.toFixed(1)),
      width: Number(box.width.toFixed(1)),
      height: Number(box.height.toFixed(1)),
    };
  }

  function visibleTextOf(el: Element): string {
    const parts: string[] = [];
    const walk = (node: Node) => {
      if (node.nodeType === Node.TEXT_NODE) {
        parts.push(node.textContent || "");
        return;
      }
      if (!(node instanceof Element)) return;
      if (node.tagName === "BR") {
        parts.push(" ");
        return;
      }
      for (const child of Array.from(node.childNodes)) walk(child);
    };
    walk(el);
    return parts.join("").replace(/\s+/g, " ").trim();
  }

  function wordCountOf(text: string): number {
    return text ? text.split(/\s+/).filter(Boolean).length : 0;
  }

  function measureTextLines(
    el: Element,
    enabled: boolean,
  ): Pick<ExtractedNode, "lineCount" | "lastLineWidth" | "prevLineWidth" | "lastLineWords"> {
    const empty = { lineCount: 1, lastLineWidth: 0, prevLineWidth: 0, lastLineWords: 0 };
    if (!enabled) return empty;
    try {
      const range = document.createRange();
      range.selectNodeContents(el);
      const rects = Array.from(range.getClientRects()).filter((box) => box.width > 1 && box.height > 1);
      if (rects.length === 0) return empty;
      const lines: Array<{ top: number; left: number; right: number }> = [];
      const lineSlack = Math.max(4, (Number.parseFloat(styleOf(el).lineHeight) || 16) * 0.35);
      for (const box of rects) {
        const existing = lines.find((line) => Math.abs(line.top - box.top) <= lineSlack);
        if (existing) {
          existing.left = Math.min(existing.left, box.left);
          existing.right = Math.max(existing.right, box.right);
        } else {
          lines.push({ top: box.top, left: box.left, right: box.right });
        }
      }
      lines.sort((a, b) => a.top - b.top);
      const last = lines[lines.length - 1]!;
      const prev = lines.length >= 2 ? lines[lines.length - 2]! : last;
      const lastWidth = Math.max(0, last.right - last.left);
      const prevWidth = Math.max(0, prev.right - prev.left);
      const words = visibleTextOf(el).split(/\s+/).filter(Boolean);
      const lastLineWords = lines.length >= 2 && lastWidth <= prevWidth * 0.45 ? 1 : Math.max(1, Math.round((lastWidth / Math.max(prevWidth, 1)) * Math.max(1, words.length / lines.length)));
      return {
        lineCount: lines.length,
        lastLineWidth: Number(lastWidth.toFixed(1)),
        prevLineWidth: Number(prevWidth.toFixed(1)),
        lastLineWords,
      };
    } catch {
      return empty;
    }
  }

  function hasChevronCue(el: Element, text: string): boolean {
    if (/[›»→▸▶]/.test(text)) return true;
    if (el.querySelector("svg, [class*='chevron'], [class*='arrow'], [data-icon*='chevron']")) return true;
    const after = getComputedStyle(el, "::after").content;
    return Boolean(after && after !== "none" && after !== "normal" && after !== '""');
  }

  function collectHoverRules(): Array<{ selector: string; fontWeight: number | null; borderWidth: number | null; visual: boolean }> {
    const rules: Array<{ selector: string; fontWeight: number | null; borderWidth: number | null; visual: boolean }> = [];
    const visit = (list: CSSRuleList) => {
      for (const rule of Array.from(list)) {
        if (rule instanceof CSSMediaRule || rule instanceof CSSSupportsRule) {
          visit(rule.cssRules);
          continue;
        }
        const styleRule = rule as CSSStyleRule;
        const selector = styleRule.selectorText ?? "";
        if (!selector.includes(":hover") || !styleRule.style) continue;
        const fontWeightRaw = styleRule.style.fontWeight;
        const borderWidthRaw = styleRule.style.borderTopWidth || styleRule.style.borderWidth;
        const visual = Boolean(
          (styleRule.style.color && styleRule.style.color !== "") ||
            (styleRule.style.backgroundColor && styleRule.style.backgroundColor !== "") ||
            (styleRule.style.textDecorationLine && styleRule.style.textDecorationLine !== "") ||
            (styleRule.style.textDecoration && styleRule.style.textDecoration !== "") ||
            (styleRule.style.boxShadow && styleRule.style.boxShadow !== "") ||
            (styleRule.style.outline && styleRule.style.outline !== "") ||
            (styleRule.style.borderColor && styleRule.style.borderColor !== "") ||
            (styleRule.style.opacity && styleRule.style.opacity !== ""),
        );
        rules.push({
          selector,
          fontWeight: fontWeightRaw ? Number.parseInt(fontWeightRaw, 10) || null : null,
          borderWidth: borderWidthRaw ? Number.parseFloat(borderWidthRaw) : null,
          visual,
        });
      }
    };
    try {
      for (const sheet of Array.from(document.styleSheets)) {
        try {
          visit(sheet.cssRules);
        } catch {
          // Cross-origin sheets stay unread.
        }
      }
    } catch {
      return rules;
    }
    return rules;
  }

  function applyHoverDeltas(
    extracted: ExtractedNode[],
    elements: Map<string, Element>,
    rules: Array<{ selector: string; fontWeight: number | null; borderWidth: number | null; visual: boolean }>,
  ): void {
    if (rules.length === 0) return;

    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    let matched = 0;
    for (const node of extracted) {
      if (matched >= 24) break;
      const el = elements.get(node.selector);
      if (!el) continue;
      if (!(node.inNav || node.inHeader || node.tag === "button" || node.tag === "a")) continue;
      if (!(node.inNav || node.inHeader) && node.tag === "a" && node.inlineLink) continue;
      const restSelectorMatches = rules.filter((rule) => {
        const rest = rule.selector
          .split(",")
          .map((part) => part.replace(/:hover/g, "").trim())
          .filter(Boolean);
        return rest.some((part) => {
          try {
            return el.matches(part);
          } catch {
            return false;
          }
        });
      });
      if (restSelectorMatches.length === 0) continue;
      matched += 1;
      const hoverWeight = restSelectorMatches.map((rule) => rule.fontWeight).find((value) => value !== null) ?? null;
      const hoverBorder = restSelectorMatches.map((rule) => rule.borderWidth).find((value) => value !== null) ?? null;
      node.hoverFontWeight = hoverWeight;
      node.hoverBorderWidth = hoverBorder;
      node.hoverVisualDelta = restSelectorMatches.some((rule) => rule.visual) || hoverWeight !== null || hoverBorder !== null;
      let widthDelta = 0;
      if (hoverWeight !== null && hoverWeight !== node.fontWeight && ctx) {
        const family = styleOf(el).fontFamily || "sans-serif";
        const size = node.fontSize;
        const label = (node.text || node.name || "").slice(0, 48);
        ctx.font = `${node.fontWeight} ${size}px ${family}`;
        const restWidth = ctx.measureText(label).width;
        ctx.font = `${hoverWeight} ${size}px ${family}`;
        widthDelta += Math.abs(ctx.measureText(label).width - restWidth);
      }
      if (hoverBorder !== null) {
        const boxSizing = styleOf(el).boxSizing;
        if (boxSizing !== "border-box") widthDelta += Math.abs(hoverBorder - node.borderTopWidth) * 2;
      }
      node.hoverWidthDelta = Number(widthDelta.toFixed(2));
    }
  }

  function parseRadius(raw: string, rect: DOMRect): number {
    if (!raw) return 0;
    if (raw.endsWith("%")) {
      const pct = Number.parseFloat(raw);
      return Number.isFinite(pct) ? (Math.min(rect.width, rect.height) * pct) / 100 : 0;
    }
    return Number.parseFloat(raw) || 0;
  }

  function readingDirection(): "ltr" | "rtl" {
    const htmlDir = (document.documentElement.getAttribute("dir") || "").toLowerCase();
    if (htmlDir === "rtl") return "rtl";
    const bodyDir = (document.body?.getAttribute("dir") || "").toLowerCase();
    if (bodyDir === "rtl") return "rtl";
    return styleOf(document.documentElement).direction === "rtl" ? "rtl" : "ltr";
  }

  function scanFocusVisible(elements: Element[]): PageSnapshot["focusVisible"] {
    let readableSheets = 0;
    let replacementRuleCount = 0;
    let explicitOutlineReset = false;
    const visit = (rules: CSSRuleList) => {
      for (const rule of Array.from(rules)) {
        if (rule instanceof CSSMediaRule || rule instanceof CSSSupportsRule) {
          visit(rule.cssRules);
          continue;
        }
        const styleRule = rule as CSSStyleRule;
        const selector = styleRule.selectorText ?? "";
        if (!selector || !styleRule.style) continue;
        const cssText = styleRule.cssText.toLowerCase();
        const resetsOutline = /outline(?:-style|-width)?\s*:\s*(none|0)/.test(cssText);
        if (/:focus-visible|:focus\b/.test(selector)) {
          const outlineStyle = (styleRule.style.outlineStyle || "").toLowerCase();
          const outlineWidth = styleRule.style.outlineWidth || "";
          const outline = (styleRule.style.outline || "").toLowerCase();
          const shadow = (styleRule.style.boxShadow || "").toLowerCase();
          const visibleOutline =
            Boolean(outlineStyle && outlineStyle !== "none" && outlineWidth !== "0px") ||
            Boolean(outline && outline !== "none" && !/\bnone\b/.test(outline));
          const visibleShadow = Boolean(shadow && shadow !== "none");
          const visibleBorder = Boolean(styleRule.style.borderTopWidth && styleRule.style.borderTopWidth !== "0px" && styleRule.style.borderTopStyle !== "none");
          const visibleBackground = Boolean(styleRule.style.backgroundColor && styleRule.style.backgroundColor !== "transparent");
          if (visibleOutline || visibleShadow || visibleBorder || visibleBackground) replacementRuleCount += 1;
          if (resetsOutline && !visibleShadow) explicitOutlineReset = true;
        } else if (resetsOutline && /(^|,|\s)(\*|a|button|input|select|textarea|summary|\[role)/.test(selector)) {
          explicitOutlineReset = true;
        }
      }
    };
    try {
      for (const sheet of Array.from(document.styleSheets)) {
        try {
          visit(sheet.cssRules);
          readableSheets += 1;
        } catch {
          // Cross-origin sheets are ignored; local author CSS still counts.
        }
      }
    } catch {
      readableSheets = 0;
    }
    const interactive = elements.filter((el) => isInteractive(el)).slice(0, 80);
    let outlineNoneInteractive = 0;
    for (const el of interactive) {
      const style = styleOf(el);
      if (style.outlineStyle === "none" || (Number.parseFloat(style.outlineWidth) || 0) === 0) outlineNoneInteractive += 1;
    }
    return {
      stylesheetReadable: readableSheets > 0,
      explicitOutlineReset,
      replacementRuleCount,
      outlineNoneInteractive,
      interactiveCount: interactive.length,
    };
  }
}
