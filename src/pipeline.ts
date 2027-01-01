import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { writeAnnotations } from "./annotate/render.js";
import { assignMarks, analyzeAttention, bindMarks, runLayer2 } from "./analysis/layer2.js";
import { runLayer1 } from "./analysis/layer1.js";
import { buildMetrics } from "./analysis/metrics.js";
import { closeSession, launchSession } from "./browser/launch.js";
import { extractSnapshot, loadTarget, runAxe } from "./browser/extract.js";
import { applyReviewSteps } from "./browser/steps.js";
import { runInteractiveAudit } from "./browser/interactive.js";
import { applyReflowZoom, auditReflow } from "./browser/reflow.js";
import { auditCls, auditReducedMotion, installClsObserver } from "./browser/motion.js";
import { applyRtlSimulation, auditRtl, detectRtlPage } from "./browser/rtl.js";
import { auditCjk, detectCjkPage } from "./browser/cjk.js";
import { auditHiddenPanels } from "./browser/panels.js";
import { auditClippedControls, auditCoveredControls } from "./browser/clipped.js";
import { auditDarkScheme, darkOnlyContrastFindings, type AuditDraft } from "./browser/scheme.js";
import { loadConfig } from "./config/load.js";
import { buildContextBrief, matchPersona, matchWorkflow } from "./context/brief.js";
import { resolveTarget } from "./safety/target.js";
import { attachGuidance } from "./guidance/options.js";
import { judgmentFindingsOf, runJudgment } from "./judgment/index.js";
import { JUDGMENT_NOTE, type ColorSchemeOption, type ContextResult, type Finding, type ReviewOptions, type ReviewResult } from "./types.js";
import { runVlmCritic } from "./vlm/critic.js";
import type { Page } from "playwright";

export async function reviewTarget(options: ReviewOptions): Promise<ReviewResult> {
  const totalStarted = Date.now();
  const cwd = options.cwd ?? process.cwd();
  const loaded = await loadConfig({
    cwd,
    ...(options.configPath ? { configPath: options.configPath } : {}),
  });
  const colorScheme: ColorSchemeOption = options.colorScheme ?? "light";
  const reflow = Boolean(options.reflow);
  const rtlRequested = Boolean(options.rtl);
  const reducedMotion = Boolean(options.reducedMotion);
  const viewport = reflow
    ? { name: options.viewport?.name ?? "reflow", width: options.viewport?.width ?? 1280, height: options.viewport?.height ?? 720 }
    : resolveViewport(options, loaded.config.viewports[0] ?? { name: "desktop", width: 1440, height: 900 });
  const persona = matchPersona(loaded.config, options.personaId);
  const workflow = matchWorkflow(loaded.config, options.workflowId, options.target);
  const target = await resolveTarget(options.target, {
    cwd,
    allowRemote: options.allowRemote ?? true,
  });
  const outDir = path.resolve(options.outDir ?? path.join(cwd, ".eyeline", stamp()));
  await mkdir(outDir, { recursive: true });

  const session = await launchSession(viewport, {
    colorScheme: colorScheme === "dark" ? "dark" : "light",
    reducedMotion,
  });
  try {
    await installClsObserver(session.page);
    const timeoutMs = options.timeoutMs ?? 20_000;
    let loadMs = await loadTarget(session.page, target.href, timeoutMs);
    await session.page.waitForTimeout(450);
    await waitForLateHydration(session.page);
    await applyReviewSteps(session.page, options.clicks, options.waitFor, timeoutMs);
    const clsDrafts = await auditCls(session.page);
    if (reflow) await applyReflowZoom(session.page);
    if (rtlRequested) await applyRtlSimulation(session.page);
    const rtlState = rtlRequested ? { rtl: true, reason: "--rtl simulation" } : await detectRtlPage(session.page);
    let snapshot = await extractSnapshot(session.page);
    console.error(
      `eyeline extract ${snapshot.extractMs}ms nodes=${snapshot.nodes.length} dom=${snapshot.domNodeCount} shadow=${snapshot.shadowRootCount} ${target.display} ${viewport.width}x${viewport.height}`,
    );
    let screenshot = await session.page.screenshot({ type: "png", fullPage: false });
    let axe = await runAxe(session.page);

    const layer1Started = Date.now();
    let metrics = await buildMetrics(snapshot, screenshot, axe.violationCount);
    let layer1 = runLayer1({
      snapshot,
      metrics,
      config: loaded.config,
      persona,
      workflow,
      viewportName: viewport.name,
      axeContrastSelectors: axe.contrastSelectors,
    });
    let layer1Ms = Date.now() - layer1Started;

    const layer2Started = Date.now();
    let attentionRaw = analyzeAttention(snapshot, workflow);
    let layer2 = runLayer2({
      snapshot,
      attention: attentionRaw,
      config: loaded.config,
      persona,
      workflow,
      viewportName: viewport.name,
      enforcePrimaryCta: Boolean(loaded.configPath),
      workflowExplicit: Boolean(options.workflowId),
    });
    let layer2Ms = Date.now() - layer2Started;

    const schemeDrafts: AuditDraft[] = [];
    if (colorScheme === "both") {
      const lightFindings = layer1;
      await session.page.emulateMedia({ colorScheme: "dark" });
      loadMs += await loadTarget(session.page, target.href, timeoutMs);
      await applyReviewSteps(session.page, options.clicks, options.waitFor, timeoutMs);
      if (reflow) await applyReflowZoom(session.page);
      if (rtlRequested) await applyRtlSimulation(session.page);
      snapshot = await extractSnapshot(session.page);
      console.error(
        `eyeline extract ${snapshot.extractMs}ms nodes=${snapshot.nodes.length} dom=${snapshot.domNodeCount} shadow=${snapshot.shadowRootCount} ${target.display} dark`,
      );
      screenshot = await session.page.screenshot({ type: "png", fullPage: false });
      axe = await runAxe(session.page);
      const darkLayer1Started = Date.now();
      metrics = await buildMetrics(snapshot, screenshot, axe.violationCount);
      layer1 = runLayer1({
        snapshot,
        metrics,
        config: loaded.config,
        persona,
        workflow,
        viewportName: viewport.name,
        axeContrastSelectors: axe.contrastSelectors,
      });
      layer1Ms += Date.now() - darkLayer1Started;
      const darkLayer2Started = Date.now();
      attentionRaw = analyzeAttention(snapshot, workflow);
      layer2 = runLayer2({
        snapshot,
        attention: attentionRaw,
        config: loaded.config,
        persona,
        workflow,
        viewportName: viewport.name,
        enforcePrimaryCta: Boolean(loaded.configPath),
        workflowExplicit: Boolean(options.workflowId),
      });
      layer2Ms += Date.now() - darkLayer2Started;
      schemeDrafts.push(...(await auditDarkScheme(session.page)));
      schemeDrafts.push(...darkOnlyContrastFindings(lightFindings, layer1));
    } else if (colorScheme === "dark") {
      schemeDrafts.push(...(await auditDarkScheme(session.page)));
    }

    const reflowDrafts = reflow ? await auditReflow(session.page) : [];
    const rtlDrafts = rtlState.rtl ? await auditRtl(session.page) : [];
    const cjkDrafts = (await detectCjkPage(session.page)) ? await auditCjk(session.page) : [];
    const motionDrafts = reducedMotion ? await auditReducedMotion(session.page) : [];
    const panelDrafts = await auditHiddenPanels(session.page);
    const clippedDrafts = await auditClippedControls(session.page);
    const coveredDrafts = await auditCoveredControls(session.page);

    let interactiveMs = 0;
    let interactiveFindings: typeof layer1 = [];
    if (options.interactive) {
      const interactiveStarted = Date.now();
      const drafts = await runInteractiveAudit(session.page);
      interactiveFindings = drafts.map((draft, index) =>
        attachGuidance(
          {
            id: `i${index + 1}`,
            mark_id: null,
            selector: draft.selector,
            bbox: draft.bbox,
            principle_id: draft.principle_id,
            severity: draft.severity,
            evidence: draft.evidence,
            source: "deterministic",
            viewport: viewport.name,
          },
          loaded.config,
          persona,
          workflow,
        ),
      );
      interactiveMs = Date.now() - interactiveStarted;
    }

    const extraFindings = [...schemeDrafts, ...reflowDrafts, ...rtlDrafts, ...cjkDrafts, ...motionDrafts, ...clsDrafts, ...panelDrafts, ...clippedDrafts, ...coveredDrafts].map((draft, index) =>
      attachGuidance(
        {
          id: `s${index + 1}`,
          mark_id: null,
          selector: draft.selector,
          bbox: draft.bbox,
          principle_id: draft.principle_id,
          severity: draft.severity,
          evidence: draft.evidence,
          source: "deterministic",
          viewport: viewport.name,
        },
        loaded.config,
        persona,
        workflow,
      ),
    );

    let findings: Finding[] = [...layer1, ...layer2, ...interactiveFindings, ...extraFindings];

    const judgment = await runJudgment({
      snapshot,
      metrics,
      config: loaded.config,
      persona,
      workflow,
      viewportName: viewport.name,
      existingFindings: findings,
      cwd,
      ...(options.graphPath ? { graphPath: options.graphPath } : {}),
      ...(options.navDepth !== undefined ? { navDepth: options.navDepth } : {}),
    });
    findings = [...findings, ...judgmentFindingsOf(judgment, findings)];

    const marks = assignMarks(snapshot, attentionRaw, findings);
    const bound = bindMarks(findings, marks, attentionRaw);
    findings = bound.findings;

    const annotateStarted = Date.now();
    const artifacts = await writeAnnotations({ screenshot, marks, findings, outDir });
    const annotateMs = Date.now() - annotateStarted;

    const context_brief = buildContextBrief({
      snapshot,
      metrics,
      attention: bound.attention,
      config: loaded.config,
      persona,
      workflow,
      viewport,
    });

    let droppedVlmFindings = 0;
    let vlmUsed = false;
    let vlmMs = 0;
    const deterministicOnly =
      Boolean(options.deterministicOnly) ||
      process.env.EYELINE_DETERMINISTIC_ONLY === "1" ||
      process.env.UX_CRITIC_DETERMINISTIC_ONLY === "1";
    if (!deterministicOnly) {
      const vlmStarted = Date.now();
      const vlm = await runVlmCritic({
        somPath: artifacts.somPath,
        marks,
        context: context_brief,
        config: loaded.config,
        persona,
        workflow,
        viewport: viewport.name,
      });
      vlmMs = Date.now() - vlmStarted;
      vlmUsed = vlm.used;
      droppedVlmFindings = vlm.dropped;
      findings = [...findings, ...vlm.findings];
    }

    const reportPath = path.join(outDir, "report.json");
    const result: ReviewResult = {
      target: target.display,
      viewport,
      colorScheme,
      reflow,
      rtl: rtlState.rtl,
      reducedMotion,
      deterministicOnly,
      vlmUsed,
      metrics,
      attention: bound.attention,
      marks,
      findings,
      objective_findings: findings,
      product_decisions: judgment.product_decisions,
      judgment: { ...judgment, objective_findings: findings },
      context_brief,
      droppedVlmFindings,
      artifacts: { outDir, ...artifacts, reportPath },
      timings: {
        launchMs: session.launchMs,
        loadMs,
        extractMs: snapshot.extractMs,
        layer1Ms,
        layer2Ms,
        annotateMs,
        vlmMs,
        interactiveMs,
        judgmentMs: judgment.judgmentMs,
        totalMs: Date.now() - totalStarted,
      },
      configPath: loaded.configPath,
      preset: loaded.config.preset,
      annotated_image_path: artifacts.annotatedPath,
      judgment_note: JUDGMENT_NOTE,
    };
    await writeFile(reportPath, JSON.stringify(compactReview(result), null, 2));
    return result;
  } finally {
    await closeSession(session);
  }
}

export async function contextTarget(options: ReviewOptions): Promise<ContextResult> {
  const review = await reviewTarget({ ...options, deterministicOnly: true });
  return {
    target: review.target,
    viewport: review.viewport,
    context_brief: review.context_brief,
    marks: review.marks,
    metrics: review.metrics,
    artifacts: {
      outDir: review.artifacts.outDir,
      screenshotPath: review.artifacts.screenshotPath,
      somPath: review.artifacts.somPath,
      annotatedPath: review.artifacts.annotatedPath,
    },
    timings: review.timings,
    configPath: review.configPath,
    preset: review.preset,
    judgment_note: JUDGMENT_NOTE,
  };
}

export function compactReview(result: ReviewResult): Record<string, unknown> {
  return {
    target: result.target,
    viewport: result.viewport,
    color_scheme: result.colorScheme,
    reflow: result.reflow,
    rtl: result.rtl,
    reduced_motion: result.reducedMotion,
    preset: result.preset,
    deterministic_only: result.deterministicOnly,
    vlm_used: result.vlmUsed,
    annotated_image_path: result.annotated_image_path,
    judgment_note: result.judgment_note,
    context_brief: result.context_brief,
    findings: result.findings.map((finding) => ({
      id: finding.id,
      mark_id: finding.mark_id,
      selector: finding.selector,
      bbox: finding.bbox,
      principle_id: finding.principle_id,
      severity: finding.severity,
      persona_impact: finding.persona_impact,
      user_impact: finding.user_impact,
      evidence: finding.evidence,
      concrete_fix: finding.concrete_fix,
      resolution_options: finding.resolution_options,
      source: finding.source,
    })),
    objective_findings: result.objective_findings.map((finding) => ({
      id: finding.id,
      mark_id: finding.mark_id,
      selector: finding.selector,
      principle_id: finding.principle_id,
      severity: finding.severity,
      evidence: finding.evidence,
      concrete_fix: finding.concrete_fix,
    })),
    product_decisions: result.product_decisions,
    judgment: {
      thesis: result.judgment.thesis,
      archetype: result.judgment.archetype,
      nav_depth: result.judgment.navDepth,
      salience: {
        entropy_norm: result.judgment.salience.entropyNorm,
        dominance_margin: result.judgment.salience.dominanceMargin,
        competing_tie: result.judgment.salience.competingTie,
        tied_actions: result.judgment.salience.tiedActions,
      },
      lattice: {
        grid_px: result.judgment.lattice.gridPx,
        residual_l1: result.judgment.lattice.residualL1,
        residual_norm: result.judgment.lattice.residualNorm,
        rail_count: result.judgment.lattice.railCount,
        fragmentation: result.judgment.lattice.fragmentation,
      },
      typography: {
        inversions: result.judgment.typography.inversions,
        style_entropy_norm: result.judgment.typography.styleEntropyNorm,
        inversion_pairs: result.judgment.typography.inversionPairs,
      },
      friction: {
        max_hick_bits: result.judgment.friction.maxHickBits,
        fitts_index: result.judgment.friction.fittsIndex,
        chrome_to_content: result.judgment.friction.chromeToContent,
        form_field_count: result.judgment.friction.formFieldCount,
      },
      topology: result.judgment.topology,
      judgment_ms: result.judgment.judgmentMs,
    },
    metrics: result.metrics,
    archetype: result.context_brief.archetype,
    marks: result.marks.map((mark) => ({
      mark_id: mark.mark_id,
      selector: mark.selector,
      name: mark.name,
      attention_tier: mark.attention_tier,
      bbox: mark.bbox,
    })),
    timings: result.timings,
    artifacts: result.artifacts,
  };
}

function resolveViewport(
  options: ReviewOptions,
  fallback: { name: string; width: number; height: number },
): { name: string; width: number; height: number } {
  if (!options.viewport) return fallback;
  return {
    name: options.viewport.name ?? (options.viewport.width <= 480 ? "mobile" : fallback.name),
    width: options.viewport.width,
    height: options.viewport.height,
  };
}

function stamp(): string {
  return new Date().toISOString().replace(/[:.]/g, "-");
}

async function waitForLateHydration(page: Page): Promise<void> {
  const readCls = () =>
    page.evaluate(() => {
      const state = (window as unknown as { __eyelineCLS?: { value: number } }).__eyelineCLS;
      return state?.value ?? 0;
    });
  const started = Date.now();
  let last = await readCls();
  while (Date.now() - started < 1200) {
    await page.waitForTimeout(160);
    const next = await readCls();
    if (next > last + 0.005) {
      last = next;
      continue;
    }
    if (Date.now() - started >= 900) break;
  }
}
