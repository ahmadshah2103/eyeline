import type { ResolutionOption, Severity } from "../types.js";
import { hasOrientation, sameDocument, scentMatches } from "./text.js";
import type { NavEdge, NavGraph, NavGraphFinding, NavNode } from "./types.js";

export function analyzeGraph(graph: NavGraph): NavGraphFinding[] {
  const findings: NavGraphFinding[] = [];
  const inbound = new Map<string, NavEdge[]>();
  for (const edge of graph.edges) {
    if (!edge.to || edge.broken) continue;
    const list = inbound.get(edge.to) ?? [];
    list.push(edge);
    inbound.set(edge.to, list);
  }

  for (const edge of graph.edges) {
    if (edge.broken) {
      findings.push(
        finding(
          "nav.broken-transition",
          "critical",
          edge.from,
          edge.id,
          `Transition "${edge.trigger.label}" from ${edge.from} failed${edge.error ? `: ${edge.error}` : "."}`,
          "A promised navigation control does not reach a screen, so the user cannot continue the path they started.",
          [
            option("nav-restore-transition", `Restore the destination for ${edge.trigger.selector}.`, "Keep the trigger label and the destination heading aligned."),
          ],
        ),
      );
      continue;
    }
    if (!edge.to) continue;
    const destination = graph.nodes[edge.to];
    if (!destination) continue;
    const labels = [destination.h1, destination.dialogTitle, destination.selectedTab, destination.activeNav, destination.title];
    const returnTrigger = /^(back|go back|return|previous|done|close|go to previous page|go to next page)\b/i.test(edge.trigger.label);
    if (!returnTrigger && !scentMatches(edge.trigger.label, labels)) {
      findings.push(
        finding(
          "nav.scent-mismatch",
          "major",
          destination.id,
          edge.id,
          `"${edge.trigger.label}" opens ${destination.id}, whose heading/nav state is "${destination.dialogTitle ?? destination.h1 ?? destination.title}".`,
          "The destination does not confirm the label the user clicked, so they cannot tell they arrived at the right place.",
          [
            option(
              "nav-align-heading",
              `Make the destination heading or active nav repeat "${edge.trigger.label}".`,
              "A matching heading can lengthen compact app chrome.",
            ),
            option(
              "nav-align-trigger",
              `Rename the trigger to match the destination heading "${destination.h1 ?? destination.dialogTitle ?? destination.title}".`,
              "Renaming nav can break muscle memory if the old label is already familiar.",
            ),
          ],
        ),
      );
    }
    const source = graph.nodes[edge.from];
    const crossedDocument = Boolean(source && destination.url && !sameDocument(source.url, destination.url));
    if (!edge.focusPreserved && !crossedDocument) {
      findings.push(
        finding(
          "nav.focus-lost",
          "minor",
          destination.id,
          edge.id,
          `Focus was lost after "${edge.trigger.label}" opened ${destination.id}.`,
          "Keyboard and screen-reader users lose their place when focus falls back to the document body.",
          [option("nav-move-focus", "Move focus to the destination heading or dialog after the transition.", "Focus moves can surprise pointer users if they also scroll the page.")],
        ),
      );
    }
  }

  for (const node of Object.values(graph.nodes)) {
    if (node.depth < 2) continue;
    if (hasOrientation(node.returnPaths)) continue;
    findings.push(
      finding(
        "nav.missing-return",
        "major",
        node.id,
        inbound.get(node.id)?.[0]?.id ?? null,
        `${node.id} is at depth ${node.depth} with no breadcrumb, back control, or highlighted parent nav.`,
        "At this depth the user cannot tell where they are or how to get back without using the browser chrome.",
        [
          option("nav-add-breadcrumb", "Add a breadcrumb that names the parent screens.", "Breadcrumbs consume header space on compact layouts."),
          option("nav-add-back", "Add a Back control that returns to the parent screen.", "A back control duplicates browser Back unless it restores in-app state."),
          option("nav-highlight-parent", "Highlight the parent nav item for this screen.", "A highlighted parent helps orientation, but it does not replace an explicit back path on deep tasks."),
        ],
      ),
    );
  }

  findings.push(...siblingHierarchyFindings(graph, inbound));
  findings.push(...weakDetailHeaderFindings(graph));
  return findings;
}

function siblingHierarchyFindings(graph: NavGraph, inbound: Map<string, NavEdge[]>): NavGraphFinding[] {
  const findings: NavGraphFinding[] = [];
  const groups = new Map<string, NavNode[]>();
  for (const node of Object.values(graph.nodes)) {
    const parents = inbound.get(node.id) ?? [];
    const parent = parents[0]?.from;
    if (!parent) continue;
    const key = `${parent}|${node.depth}`;
    const list = groups.get(key) ?? [];
    list.push(node);
    groups.set(key, list);
  }

  for (const siblings of groups.values()) {
    if (siblings.length < 2) continue;
    const sized = siblings.filter((node) => (node.hierarchy.h1Size ?? 0) > 0);
    if (sized.length < 2) continue;
    const sizes = sized.map((node) => node.hierarchy.h1Size ?? 0);
    const max = Math.max(...sizes);
    const min = Math.min(...sizes);
    if (min > 0 && max / min >= 1.4) {
      const loud = sized.find((node) => node.hierarchy.h1Size === max);
      const quiet = sized.find((node) => node.hierarchy.h1Size === min);
      findings.push(
        finding(
          "nav.sibling-hierarchy",
          "major",
          loud?.id ?? null,
          null,
          `Sibling screens jump from ${min}px to ${max}px headings (${quiet?.h1 ?? quiet?.id} vs ${loud?.h1 ?? loud?.id}).`,
          "Sibling screens at the same depth should feel like one level; a sudden heading-scale jump makes one screen look like a different product.",
          [option("nav-align-sibling-type", "Use the same heading size and weight on sibling screens.", "A shared heading scale can make a marketing sibling look quieter.")],
        ),
      );
    }

    const chrome = siblings.map((node) => node.hierarchy.navChromeWeight ?? 0).filter((value) => value > 0);
    if (chrome.length >= 2) {
      const maxChrome = Math.max(...chrome);
      const minChrome = Math.min(...chrome);
      if (minChrome > 0 && maxChrome / minChrome >= 1.6) {
        findings.push(
          finding(
            "nav.sibling-hierarchy",
            "minor",
            siblings[0]?.id ?? null,
            null,
            `Sibling screens change navigation chrome weight from ${minChrome.toFixed(1)} to ${maxChrome.toFixed(1)}.`,
            "A heavier nav on one sibling pulls attention away from that screen's content.",
            [option("nav-align-chrome", "Keep nav chrome weight consistent across sibling screens.", "One screen may need a temporary banner; keep the persistent nav stable.")],
          ),
        );
      }
    }
  }
  return findings;
}

function weakDetailHeaderFindings(graph: NavGraph): NavGraphFinding[] {
  const findings: NavGraphFinding[] = [];
  for (const node of Object.values(graph.nodes)) {
    if (node.depth < 1) continue;
    const h1Size = node.hierarchy.h1Size ?? 0;
    const chromeSize = node.hierarchy.navChromeSize ?? 0;
    if (h1Size <= 0 || chromeSize <= 0) continue;
    if (h1Size >= chromeSize) continue;
    findings.push(
      finding(
        "nav.weak-detail-header",
        "minor",
        node.id,
        null,
        `${node.id} uses a ${h1Size}px heading against ${chromeSize}px navigation chrome.`,
        "On a detail screen the title and way back should outrank secondary chrome, or the user scans the sidebar before the record they opened.",
        [
          option("nav-strengthen-header", "Increase the detail heading or add a visible Back control.", "A stronger header uses vertical space the detail body wants."),
          option("nav-quiet-chrome", "Reduce secondary nav weight on detail screens.", "Quieter chrome can make sibling destinations harder to spot."),
        ],
      ),
    );
  }
  return findings;
}

function finding(
  principle_id: string,
  severity: Severity,
  screen_id: string | null,
  edge_id: string | null,
  evidence: string,
  user_impact: string,
  resolution_options: ResolutionOption[],
): NavGraphFinding {
  return {
    id: `${principle_id}:${screen_id ?? "graph"}:${edge_id ?? "node"}`,
    principle_id,
    severity,
    screen_id,
    edge_id,
    evidence,
    user_impact,
    resolution_options,
  };
}

function option(id: string, summary: string, tradeoff: string): ResolutionOption {
  return {
    id,
    summary,
    selector: null,
    mark_id: null,
    change: { kind: "hierarchy", suggestion: summary },
    tradeoff,
  };
}
