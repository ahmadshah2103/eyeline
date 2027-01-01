#!/usr/bin/env node
import { Command } from "commander";
import { compareTargets } from "./compare.js";
import { initConfig } from "./config/init.js";
import { startMcpServer } from "./mcp/server.js";
import { diffNavGraphFiles, formatNavGraph, formatNavGraphDiff, runNavGraph } from "./graph/run.js";
import { compactReview, contextTarget, reviewTarget } from "./pipeline.js";
import { formatCompare, formatContext, formatReview } from "./report/format.js";

const program = new Command();

program
  .name("eyeline")
  .description("Sightline & UX Sense Engine for coding agents: deterministic measurement, Set-of-Mark annotation, and tradeoff-aware fixes.")
  .version("11.0.0");

program
  .command("review")
  .argument("<target>", "URL or HTML file")
  .option("-c, --config <path>", "Path to eyeline.config.yaml")
  .option("--out <dir>", "Output directory")
  .option("--viewport <wxh>", "Viewport, e.g. 1280x800")
  .option("--deterministic-only", "Skip the optional VLM layer")
  .option("--json", "Print compact JSON")
  .option("--persona <id>", "Persona id from eyeline.config.yaml")
  .option("--workflow <id>", "Workflow id from eyeline.config.yaml")
  .option("--interactive", "Run keyboard, form, and modal/drawer flow audits")
  .option("--color-scheme <mode>", "light | dark | both", "light")
  .option("--reflow", "Audit 200% zoom / WCAG 1.4.10 reflow at 1280x720")
  .option("--rtl", "Force RTL simulation and audit RTL/BiDi layout")
  .option("--reduced-motion", "Emulate prefers-reduced-motion: reduce and audit motion")
  .option("--click <selector>", "Click a selector after load; repeat for SPA screens", collect, [])
  .option("--wait-for <selector>", "Wait for a selector after load and after clicks")
  .action(async (target: string, opts: Record<string, string | boolean | string[] | undefined>) => {
    const result = await reviewTarget({
      target,
      deterministicOnly: Boolean(opts.deterministicOnly) || !hasVlmKey(),
      interactive: Boolean(opts.interactive),
      colorScheme: parseColorScheme(typeof opts.colorScheme === "string" ? opts.colorScheme : undefined),
      reflow: Boolean(opts.reflow),
      rtl: Boolean(opts.rtl),
      reducedMotion: Boolean(opts.reducedMotion),
      ...(typeof opts.config === "string" ? { configPath: opts.config } : {}),
      ...(typeof opts.out === "string" ? { outDir: opts.out } : {}),
      ...(typeof opts.persona === "string" ? { personaId: opts.persona } : {}),
      ...(typeof opts.workflow === "string" ? { workflowId: opts.workflow } : {}),
      ...(typeof opts.viewport === "string" ? { viewport: parseViewport(opts.viewport) } : {}),
      ...(Array.isArray(opts.click) && opts.click.length ? { clicks: opts.click } : {}),
      ...(typeof opts.waitFor === "string" ? { waitFor: opts.waitFor } : {}),
    });
    if (opts.json) console.log(JSON.stringify(compactReview(result), null, 2));
    else console.log(formatReview(result));
    process.exitCode = result.objective_findings.some((finding) => finding.severity === "critical" || finding.severity === "major") ? 1 : 0;
  });

program
  .command("context")
  .argument("<target>", "URL or HTML file")
  .option("-c, --config <path>", "Path to eyeline.config.yaml")
  .option("--out <dir>", "Output directory")
  .option("--viewport <wxh>", "Viewport, e.g. 1280x800")
  .option("--json", "Print compact JSON")
  .action(async (target: string, opts: Record<string, string | boolean | undefined>) => {
    const result = await contextTarget({
      target,
      deterministicOnly: true,
      ...(typeof opts.config === "string" ? { configPath: opts.config } : {}),
      ...(typeof opts.out === "string" ? { outDir: opts.out } : {}),
      ...(typeof opts.viewport === "string" ? { viewport: parseViewport(opts.viewport) } : {}),
    });
    if (opts.json) console.log(JSON.stringify(result, null, 2));
    else console.log(formatContext(result));
  });

program
  .command("flow")
  .argument("<target>", "URL or HTML file")
  .option("-c, --config <path>", "Path to eyeline.config.yaml")
  .option("--out <dir>", "Output directory")
  .option("--viewport <wxh>", "Viewport, e.g. 1280x800")
  .option("--json", "Print compact JSON")
  .action(async (target: string, opts: Record<string, string | boolean | undefined>) => {
    const result = await reviewTarget({
      target,
      deterministicOnly: true,
      interactive: true,
      ...(typeof opts.config === "string" ? { configPath: opts.config } : {}),
      ...(typeof opts.out === "string" ? { outDir: opts.out } : {}),
      ...(typeof opts.viewport === "string" ? { viewport: parseViewport(opts.viewport) } : {}),
    });
    if (opts.json) console.log(JSON.stringify(compactReview(result), null, 2));
    else console.log(formatReview(result));
    process.exitCode = result.objective_findings.some((finding) => finding.severity === "critical" || finding.severity === "major") ? 1 : 0;
  });

program
  .command("compare")
  .argument("<before>", "Before URL or HTML file")
  .argument("<after>", "After URL or HTML file")
  .option("-c, --config <path>", "Path to eyeline.config.yaml")
  .option("--out <dir>", "Output directory")
  .option("--viewport <wxh>", "Viewport, e.g. 1280x800")
  .option("--deterministic-only", "Skip the optional VLM layer")
  .option("--interactive", "Run keyboard, form, and modal/drawer flow audits")
  .option("--color-scheme <mode>", "light | dark | both", "light")
  .option("--reflow", "Audit 200% zoom / WCAG 1.4.10 reflow at 1280x720")
  .option("--rtl", "Force RTL simulation and audit RTL/BiDi layout")
  .option("--reduced-motion", "Emulate prefers-reduced-motion: reduce and audit motion")
  .option("--json", "Print compact JSON")
  .action(async (before: string, after: string, opts: Record<string, string | boolean | undefined>) => {
    const result = await compareTargets(before, after, {
      deterministicOnly: Boolean(opts.deterministicOnly) || !hasVlmKey(),
      interactive: Boolean(opts.interactive),
      colorScheme: parseColorScheme(opts.colorScheme),
      reflow: Boolean(opts.reflow),
      rtl: Boolean(opts.rtl),
      reducedMotion: Boolean(opts.reducedMotion),
      ...(typeof opts.config === "string" ? { configPath: opts.config } : {}),
      ...(typeof opts.out === "string" ? { outDir: opts.out } : {}),
      ...(typeof opts.viewport === "string" ? { viewport: parseViewport(opts.viewport) } : {}),
    });
    if (opts.json) {
      console.log(
        JSON.stringify(
          {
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
          },
          null,
          2,
        ),
      );
    } else {
      console.log(formatCompare(result));
    }
  });

program
  .command("init")
  .option("--preset <name>", "linear-minimal | adobe-spectrum | saas-dashboard", "linear-minimal")
  .option("--primary-cta <label>", "Expected primary CTA label", "Continue")
  .option("--force", "Overwrite an existing eyeline.config.yaml")
  .action(async (opts: { preset: string; primaryCta: string; force?: boolean }) => {
    const result = await initConfig({
      preset: opts.preset,
      primaryCta: opts.primaryCta,
      force: Boolean(opts.force),
    });
    if (!result.created) {
      console.error(`eyeline.config.yaml already exists at ${result.path}. Re-run with --force to overwrite.`);
      process.exitCode = 1;
      return;
    }
    console.log(`Wrote ${result.path}`);
  });

program
  .command("graph")
  .argument("<target>", "URL, HTML file, or the word diff")
  .argument("[before]", "Previous eyeline-graph.json when target is diff")
  .argument("[after]", "Later eyeline-graph.json when target is diff")
  .option("--graph <path>", "Persistent graph file to merge into", "eyeline-graph.json")
  .option("--out <dir>", "Output directory")
  .option("--viewport <wxh>", "Viewport, e.g. 1280x800")
  .option("--max-depth <n>", "Maximum navigation depth", "3")
  .option("--max-screens <n>", "Maximum screens to record", "16")
  .option("--max-triggers <n>", "Maximum outbound triggers per screen", "8")
  .option("--no-merge", "Replace the saved graph instead of merging")
  .option("--click <selector>", "Click a selector after load before crawling", collect, [])
  .option("--wait-for <selector>", "Wait for a selector after load")
  .option("--json", "Print compact JSON")
  .action(async (target: string, before: string | undefined, after: string | undefined, opts: Record<string, string | boolean | string[] | undefined>) => {
    if (target === "diff") {
      if (!before || !after) throw new Error("Usage: eyeline graph diff <before.json> <after.json>");
      const diff = await diffNavGraphFiles(before, after);
      if (opts.json) console.log(JSON.stringify(diff, null, 2));
      else console.log(formatNavGraphDiff(diff));
      process.exitCode = diff.findings.some((finding) => finding.severity === "critical" || finding.severity === "major") ? 1 : 0;
      return;
    }
    const result = await runNavGraph({
      target,
      merge: opts.merge !== false,
      ...(typeof opts.graph === "string" ? { graphPath: opts.graph } : {}),
      ...(typeof opts.out === "string" ? { outDir: opts.out } : {}),
      ...(typeof opts.viewport === "string" ? { viewport: parseViewport(opts.viewport) } : {}),
      ...(typeof opts.maxDepth === "string" ? { maxDepth: Number(opts.maxDepth) } : {}),
      ...(typeof opts.maxScreens === "string" ? { maxScreens: Number(opts.maxScreens) } : {}),
      ...(typeof opts.maxTriggers === "string" ? { maxTriggers: Number(opts.maxTriggers) } : {}),
      ...(Array.isArray(opts.click) && opts.click.length ? { clicks: opts.click } : {}),
      ...(typeof opts.waitFor === "string" ? { waitFor: opts.waitFor } : {}),
    });
    if (opts.json) console.log(JSON.stringify(result, null, 2));
    else console.log(formatNavGraph(result));
    process.exitCode = result.findings.some((finding) => finding.severity === "critical" || finding.severity === "major") ? 1 : 0;
  });

program.command("mcp").description("Start the stdio MCP server").action(() => {
  startMcpServer();
});

program.parseAsync(process.argv).catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(2);
});

function collect(value: string, previous: string[]): string[] {
  return previous.concat([value]);
}

function parseViewport(value: string): { width: number; height: number } {
  const match = value.match(/^(\d+)x(\d+)$/);
  if (!match) throw new Error(`Invalid viewport: ${value}`);
  return { width: Number(match[1]), height: Number(match[2]) };
}

function parseColorScheme(value: string | boolean | undefined): "light" | "dark" | "both" {
  if (value === undefined || value === "light") return "light";
  if (value === "dark" || value === "both") return value;
  throw new Error(`Invalid color scheme: ${String(value)}`);
}

function hasVlmKey(): boolean {
  return Boolean(
    process.env.OPENAI_API_KEY ||
      process.env.GEMINI_API_KEY ||
      process.env.EYELINE_VLM_API_KEY ||
      process.env.UX_CRITIC_VLM_API_KEY,
  );
}
