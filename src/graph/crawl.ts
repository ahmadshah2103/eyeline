import type { Page } from "playwright";
import { closeSession, launchSession } from "../browser/launch.js";
import { loadTarget } from "../browser/extract.js";
import { applyReviewSteps } from "../browser/steps.js";
import { resolveTarget } from "../safety/target.js";
import { captureScreen, clickTrigger, discoverTriggers } from "./capture.js";
import { emptyGraph } from "./persist.js";
import { hasOrientation, screenId } from "./text.js";
import type { NavEdge, NavGraph, NavGraphOptions, NavNode, NavTrigger, ScreenCapture } from "./types.js";

interface QueueItem {
  id: string;
  path: NavTrigger[];
  depth: number;
}

export async function crawlGraph(options: NavGraphOptions): Promise<NavGraph> {
  const cwd = options.cwd ?? process.cwd();
  const target = await resolveTarget(options.target, { cwd, allowRemote: true });
  const viewport = options.viewport ?? { width: 1440, height: 900 };
  const maxDepth = options.maxDepth ?? 3;
  const maxScreens = options.maxScreens ?? 16;
  const maxTriggers = options.maxTriggers ?? 8;
  const timeoutMs = options.timeoutMs ?? 20_000;
  const session = await launchSession(viewport);
  try {
    const graph = emptyGraph();
    const queue: QueueItem[] = [];
    const seen = new Set<string>();

    const entry = await openPath(session.page, target.href, [], options, timeoutMs);
    const entryNode = toNode(entry, null, 0);
    graph.entry = entryNode.id;
    graph.nodes[entryNode.id] = entryNode;
    seen.add(entryNode.id);
    queue.push({ id: entryNode.id, path: [], depth: 0 });

    while (queue.length > 0 && Object.keys(graph.nodes).length < maxScreens) {
      const current = queue.shift();
      if (!current || current.depth >= maxDepth) continue;
      await openPath(session.page, target.href, current.path, options, timeoutMs);
      const triggers = await discoverTriggers(session.page, maxTriggers);
      for (const trigger of triggers) {
        await openPath(session.page, target.href, current.path, options, timeoutMs);
        const started = Date.now();
        let broken = false;
        let error: string | null = null;
        let destination: ScreenCapture | null = null;
        try {
          await clickTrigger(session.page, trigger.selector, timeoutMs);
          destination = await captureScreen(session.page);
        } catch (caught) {
          broken = true;
          error = caught instanceof Error ? caught.message : String(caught);
        }
        const latencyMs = Date.now() - started;
        const toId = destination ? screenId(destination) : null;
        if (!broken && destination?.url && graph.nodes[current.id]?.url) {
          try {
            const from = new URL(graph.nodes[current.id]!.url);
            const to = new URL(destination.url);
            if (from.origin !== to.origin) continue;
          } catch {
            // Keep the transition when URL parsing fails.
          }
        }
        if (!broken && toId === current.id) continue;

        const edge: NavEdge = {
          id: `${current.id}->${trigger.selector}`,
          from: current.id,
          to: toId,
          trigger,
          latencyMs,
          focusPreserved: Boolean(destination?.focusTag),
          returnPath: destination ? hasOrientation(returnPathsOf(destination)) : false,
          broken,
          error,
        };
        upsertEdge(graph, edge);

        if (!destination || !toId || broken) continue;
        if (!seen.has(toId)) {
          seen.add(toId);
          graph.nodes[toId] = toNode(destination, trigger.label, current.depth + 1);
          if (current.depth + 1 < maxDepth && Object.keys(graph.nodes).length < maxScreens) {
            queue.push({ id: toId, path: [...current.path, trigger], depth: current.depth + 1 });
          }
        } else {
          const existing = graph.nodes[toId];
          if (existing && current.depth + 1 < existing.depth) {
            existing.depth = current.depth + 1;
            existing.trigger = trigger.label;
          }
        }
      }
    }

    graph.updatedAt = new Date().toISOString();
    return graph;
  } finally {
    await closeSession(session);
  }
}

async function openPath(
  page: Page,
  href: string,
  path: NavTrigger[],
  options: NavGraphOptions,
  timeoutMs: number,
): Promise<ScreenCapture> {
  await loadTarget(page, href, timeoutMs);
  await applyReviewSteps(page, options.clicks, options.waitFor, timeoutMs);
  for (const step of path) {
    await clickTrigger(page, step.selector, timeoutMs);
  }
  return captureScreen(page);
}

function toNode(capture: ScreenCapture, trigger: string | null, depth: number): NavNode {
  return {
    id: screenId(capture),
    url: capture.url,
    trigger,
    depth,
    title: capture.title,
    h1: capture.h1,
    dialogTitle: capture.dialogTitle,
    selectedTab: capture.selectedTab,
    activeNav: capture.activeNav,
    landmarks: capture.landmarks,
    primaryActions: capture.primaryActions,
    hierarchy: {
      h1Size: capture.h1Size,
      h1Weight: capture.h1Weight,
      primaryCtaLabel: capture.primaryCtaLabel,
      primaryCtaProminence: capture.primaryCtaProminence,
      navChromeWeight: capture.navChromeWeight,
      navChromeSize: capture.navChromeSize,
    },
    returnPaths: returnPathsOf(capture),
    visitedAt: new Date().toISOString(),
  };
}

function returnPathsOf(capture: ScreenCapture) {
  return {
    breadcrumb: capture.breadcrumb,
    backControl: capture.backControl,
    activeNav: Boolean(capture.activeNav || capture.selectedTab),
  };
}

function upsertEdge(graph: NavGraph, edge: NavEdge): void {
  const index = graph.edges.findIndex(
    (item) => item.from === edge.from && item.trigger.selector === edge.trigger.selector && item.trigger.label === edge.trigger.label,
  );
  if (index >= 0) graph.edges[index] = edge;
  else graph.edges.push(edge);
}
