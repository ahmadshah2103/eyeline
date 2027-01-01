import type { PageArchetype, PageSnapshot } from "../types.js";

export function inferArchetype(snapshot: PageSnapshot): PageArchetype {
  if (/docs\.|\/docs(\/|$)|developer\.mozilla\.org|documentation/i.test(`${snapshot.url} ${snapshot.title}`)) {
    return "article_docs";
  }
  const visibleLinks = snapshot.nodes.filter((node) => node.tag === "a" && node.interactive).length;
  if (visibleLinks >= 40 && snapshot.archetypeHint === "landing") return "dense_reference";
  if (snapshot.archetypeHint) return snapshot.archetypeHint;
  const links = snapshot.nodes.filter((node) => node.tag === "a" && node.interactive).length;
  const inputs = snapshot.nodes.filter((node) => ["input", "select", "textarea"].includes(node.tag)).length;
  const paragraphs = snapshot.nodes.filter((node) => node.tag === "p").length;
  const hasSidebar = snapshot.regions.some((region) => region.role === "sidebar");
  if (inputs >= 3 && links < 25) return "form_flow";
  if (links >= 80) return "dense_reference";
  if (hasSidebar && snapshot.nodes.some((node) => node.inMain) && links < 40) return "app_dashboard";
  if (paragraphs >= 6) return "article_docs";
  if (links >= 40) return "dense_reference";
  return "landing";
}

export function isDenseArchetype(archetype: PageArchetype): boolean {
  return archetype === "dense_reference" || archetype === "article_docs";
}
