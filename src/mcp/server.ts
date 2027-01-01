import { McpServer } from "@modelcontextprotocol/server";
import { serveStdio } from "@modelcontextprotocol/server/stdio";
import { z } from "zod";
import { compareTargets } from "../compare.js";
import { initConfig } from "../config/init.js";
import { diffNavGraphFiles, runNavGraph } from "../graph/run.js";
import { compactReview, contextTarget, reviewTarget } from "../pipeline.js";
import { JUDGMENT_NOTE } from "../types.js";

const reviewInput = z.object({
  url: z.string().describe("Local HTML file, localhost URL, or live URL"),
  config_path: z.string().optional(),
  viewport_width: z.number().int().positive().optional(),
  viewport_height: z.number().int().positive().optional(),
  deterministic_only: z.boolean().optional(),
  persona_id: z.string().optional(),
  workflow_id: z.string().optional(),
  out_dir: z.string().optional(),
  interactive: z.boolean().optional(),
  color_scheme: z.enum(["light", "dark", "both"]).optional(),
  reflow: z.boolean().optional(),
  rtl: z.boolean().optional(),
  reduced_motion: z.boolean().optional(),
  click: z.array(z.string()).optional(),
  wait_for: z.string().optional(),
});

export function createEyelineServer(): McpServer {
  const server = new McpServer({ name: "eyeline", version: "12.0.0" });

  server.registerTool(
    "ux_context",
    {
      description:
        "Extract structured UX context for a screen: layout regions, attention distribution, persona/workflow, and user goal. Use this before editing UI.",
      inputSchema: reviewInput,
    },
    async (args) => {
      const result = await contextTarget(toReviewOptions(args));
      return jsonResult({
        context_brief: result.context_brief,
        marks: result.marks,
        metrics: result.metrics,
        annotated_image_path: result.artifacts.annotatedPath,
        som_image_path: result.artifacts.somPath,
        judgment_note: JUDGMENT_NOTE,
      });
    },
  );

  server.registerTool(
    "ux_review",
    {
      description:
        "Review a rendered UI. Returns context_brief, objective_findings (the deterministic 95%), and product_decisions (the stakeholder 5%) with measured metrics and trade-offs. Deterministic by default when no VLM key is set. Pass interactive=true to audit keyboard focus, forms, and modal/drawer flows. Pass color_scheme=dark|both, reflow=true, rtl=true, or reduced_motion=true for scheme, zoom, RTL/BiDi, and motion checks.",
      inputSchema: reviewInput,
    },
    async (args) => {
      const result = await reviewTarget(toReviewOptions(args));
      return jsonResult(compactReview(result));
    },
  );

  server.registerTool(
    "ux_flow",
    {
      description:
        "Run deterministic interactive UX audits: Tab order and focus-visible indicators, form labels/errors/button states, and modal backdrop, Escape, and focus containment.",
      inputSchema: reviewInput,
    },
    async (args) => {
      const result = await reviewTarget({ ...toReviewOptions(args), interactive: true, deterministicOnly: true });
      return jsonResult(compactReview(result));
    },
  );

  server.registerTool(
    "ux_compare",
    {
      description:
        "Compare before/after UIs after a judgment-driven fix. Returns resolved/introduced findings and a pairwise winner.",
      inputSchema: z.object({
        before: z.string(),
        after: z.string(),
        config_path: z.string().optional(),
        deterministic_only: z.boolean().optional(),
        out_dir: z.string().optional(),
        viewport_width: z.number().int().positive().optional(),
        viewport_height: z.number().int().positive().optional(),
        interactive: z.boolean().optional(),
        color_scheme: z.enum(["light", "dark", "both"]).optional(),
        reflow: z.boolean().optional(),
        rtl: z.boolean().optional(),
        reduced_motion: z.boolean().optional(),
      }),
    },
    async (args) => {
      const result = await compareTargets(args.before, args.after, {
        deterministicOnly: args.deterministic_only ?? true,
        ...(args.config_path ? { configPath: args.config_path } : {}),
        ...(args.out_dir ? { outDir: args.out_dir } : {}),
        ...(args.viewport_width && args.viewport_height
          ? { viewport: { width: args.viewport_width, height: args.viewport_height } }
          : {}),
        ...(args.interactive ? { interactive: true } : {}),
        ...(args.color_scheme ? { colorScheme: args.color_scheme } : {}),
        ...(args.reflow ? { reflow: true } : {}),
        ...(args.rtl ? { rtl: true } : {}),
        ...(args.reduced_motion ? { reducedMotion: true } : {}),
      });
      return jsonResult({
        pairwise: result.pairwise,
        resolved: result.resolved,
        introduced: result.introduced,
        remaining: result.remaining,
        before_objective_findings: result.before.objective_findings,
        after_objective_findings: result.after.objective_findings,
        before_product_decisions: result.before.product_decisions,
        after_product_decisions: result.after.product_decisions,
        before_annotated_image_path: result.before.annotated_image_path,
        after_annotated_image_path: result.after.annotated_image_path,
        judgment_note: result.judgment_note,
      });
    },
  );

  server.registerTool(
    "ux_nav_graph",
    {
      description:
        "Crawl an app or site into a durable navigation graph (eyeline-graph.json). Records screens, triggers, return paths, hierarchy findings, graph topology (sinks, dead ends, diameter, primary-action depth), objective_findings, and product_decisions. Pass before_graph and after_graph to diff two saved graphs.",
      inputSchema: z.object({
        url: z.string().optional().describe("Entry URL or HTML file to crawl"),
        graph_path: z.string().optional(),
        out_dir: z.string().optional(),
        viewport_width: z.number().int().positive().optional(),
        viewport_height: z.number().int().positive().optional(),
        max_depth: z.number().int().positive().optional(),
        max_screens: z.number().int().positive().optional(),
        max_triggers: z.number().int().positive().optional(),
        merge: z.boolean().optional(),
        click: z.array(z.string()).optional(),
        wait_for: z.string().optional(),
        before_graph: z.string().optional(),
        after_graph: z.string().optional(),
      }),
    },
    async (args) => {
      if (args.before_graph && args.after_graph) {
        return jsonResult(await diffNavGraphFiles(args.before_graph, args.after_graph));
      }
      if (!args.url) throw new Error("ux_nav_graph requires url, or before_graph and after_graph.");
      const result = await runNavGraph({
        target: args.url,
        ...(args.graph_path ? { graphPath: args.graph_path } : {}),
        ...(args.out_dir ? { outDir: args.out_dir } : {}),
        ...(args.viewport_width && args.viewport_height
          ? { viewport: { width: args.viewport_width, height: args.viewport_height } }
          : {}),
        ...(args.max_depth ? { maxDepth: args.max_depth } : {}),
        ...(args.max_screens ? { maxScreens: args.max_screens } : {}),
        ...(args.max_triggers ? { maxTriggers: args.max_triggers } : {}),
        ...(args.merge === false ? { merge: false } : {}),
        ...(args.click?.length ? { clicks: args.click } : {}),
        ...(args.wait_for ? { waitFor: args.wait_for } : {}),
      });
      return jsonResult(result);
    },
  );

  server.registerTool(
    "ux_init_config",
    {
      description: "Scaffold a git-versioned eyeline.config.yaml team constitution in the current working directory.",
      inputSchema: z.object({
        preset: z.enum(["linear-minimal", "adobe-spectrum", "saas-dashboard"]).optional(),
        force: z.boolean().optional(),
        primary_cta: z.string().optional(),
        cwd: z.string().optional(),
      }),
    },
    async (args) => {
      const result = await initConfig({
        ...(args.preset ? { preset: args.preset } : {}),
        ...(args.force ? { force: args.force } : {}),
        ...(args.primary_cta ? { primaryCta: args.primary_cta } : {}),
        ...(args.cwd ? { cwd: args.cwd } : {}),
      });
      return jsonResult(result);
    },
  );

  return server;
}

export function startMcpServer(): void {
  serveStdio(() => createEyelineServer());
}

function toReviewOptions(args: z.infer<typeof reviewInput>) {
  return {
    target: args.url,
    deterministicOnly: args.deterministic_only ?? !hasVlmKey(),
    ...(args.config_path ? { configPath: args.config_path } : {}),
    ...(args.out_dir ? { outDir: args.out_dir } : {}),
    ...(args.persona_id ? { personaId: args.persona_id } : {}),
    ...(args.workflow_id ? { workflowId: args.workflow_id } : {}),
    ...(args.viewport_width && args.viewport_height
      ? { viewport: { width: args.viewport_width, height: args.viewport_height } }
      : {}),
    ...(args.interactive ? { interactive: true } : {}),
    ...(args.color_scheme ? { colorScheme: args.color_scheme } : {}),
    ...(args.reflow ? { reflow: true } : {}),
    ...(args.rtl ? { rtl: true } : {}),
    ...(args.reduced_motion ? { reducedMotion: true } : {}),
    ...(args.click?.length ? { clicks: args.click } : {}),
    ...(args.wait_for ? { waitFor: args.wait_for } : {}),
  };
}

function hasVlmKey(): boolean {
  return Boolean(
    process.env.OPENAI_API_KEY ||
      process.env.GEMINI_API_KEY ||
      process.env.EYELINE_VLM_API_KEY ||
      process.env.UX_CRITIC_VLM_API_KEY,
  );
}

function jsonResult(payload: unknown) {
  return {
    content: [{ type: "text" as const, text: JSON.stringify(payload) }],
  };
}
