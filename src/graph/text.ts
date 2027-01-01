const STOP = new Set(["the", "and", "for", "with", "from", "your", "this", "that", "api", "keys"]);

export function normalizeLabel(value: string | null | undefined): string {
  return (value ?? "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function labelTokens(value: string | null | undefined): string[] {
  return normalizeLabel(value)
    .split(" ")
    .filter((token) => token.length >= 3 && !STOP.has(token));
}

export function scentMatches(trigger: string, destinations: Array<string | null | undefined>): boolean {
  const needle = normalizeLabel(trigger);
  if (!needle) return true;
  const haystacks = destinations.map((item) => normalizeLabel(item)).filter(Boolean);
  if (haystacks.length === 0) return false;
  if (haystacks.some((hay) => hay.includes(needle) || needle.includes(hay))) return true;

  const triggerTokens = labelTokens(trigger);
  if (triggerTokens.length === 0) {
    return haystacks.some((hay) => hay.split(" ").includes(needle));
  }
  return haystacks.some((hay) => {
    const destTokens = new Set(labelTokens(hay));
    const overlap = triggerTokens.filter((token) => destTokens.has(token) || hay.includes(token));
    return overlap.length >= Math.ceil(triggerTokens.length / 2);
  });
}

export function slug(value: string): string {
  return normalizeLabel(value).replace(/\s+/g, "-").slice(0, 80) || "screen";
}

export function canonicalUrl(raw: string): string {
  try {
    const url = new URL(raw);
    if (url.pathname.length > 1) url.pathname = url.pathname.replace(/\/+$/, "");
    if (url.hash && !url.hash.startsWith("#/") && !url.hash.startsWith("#!")) url.hash = "";
    return url.href;
  } catch {
    return raw;
  }
}

export function sameDocument(fromUrl: string, toUrl: string): boolean {
  try {
    const from = new URL(fromUrl);
    const to = new URL(toUrl);
    return from.origin === to.origin && from.pathname === to.pathname && from.search === to.search;
  } catch {
    return fromUrl === toUrl;
  }
}

export function screenId(capture: {
  url: string;
  h1: string | null;
  dialogTitle: string | null;
  selectedTab: string | null;
  activeNav: string | null;
}): string {
  const base = canonicalUrl(capture.url);
  const state = [
    capture.dialogTitle ? `dialog:${slug(capture.dialogTitle)}` : "",
    capture.selectedTab ? `tab:${slug(capture.selectedTab)}` : "",
    capture.activeNav ? `nav:${slug(capture.activeNav)}` : "",
    !capture.dialogTitle && capture.h1 ? `h1:${slug(capture.h1)}` : "",
  ].filter(Boolean);
  return state.length > 0 ? `${base}#${state.join("|")}` : base;
}

export function hasOrientation(paths: { breadcrumb: boolean; backControl: boolean; activeNav: boolean }): boolean {
  return paths.breadcrumb || paths.backControl || paths.activeNav;
}
