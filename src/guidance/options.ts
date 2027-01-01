import type {
  Finding,
  Persona,
  ResolutionOption,
  UxConfig,
  Workflow,
} from "../types.js";

export function personaImpact(
  persona: Persona | null,
  workflow: Workflow | null,
  detail: string,
): string {
  const who = persona
    ? `${persona.role} (${persona.expertise}, state: ${persona.state})`
    : "the target user";
  const goal = workflow?.primary_cta
    ? `while trying to reach "${workflow.primary_cta}"`
    : persona
      ? `while trying to ${persona.primary_goal}`
      : "while completing the primary task";
  return `${who} ${goal}: ${detail}`;
}

export function attachGuidance(
  finding: Omit<Finding, "resolution_options" | "user_impact" | "persona_impact" | "concrete_fix"> & {
    persona_impact?: string;
    user_impact?: string;
    concrete_fix?: string;
    resolution_options?: ResolutionOption[];
  },
  config: UxConfig,
  persona: Persona | null,
  workflow: Workflow | null,
): Finding {
  const options =
    finding.resolution_options && finding.resolution_options.length > 0
      ? finding.resolution_options.slice(0, 3)
      : resolutionOptionsFor(finding.principle_id, finding.selector, finding.mark_id, config);
  const impact =
    finding.user_impact ??
    finding.persona_impact ??
    personaImpact(persona, workflow, defaultImpact(finding.principle_id));
  return {
    id: finding.id,
    mark_id: finding.mark_id,
    selector: finding.selector,
    bbox: finding.bbox,
    principle_id: finding.principle_id,
    severity: finding.severity,
    persona_impact: finding.persona_impact ?? impact,
    user_impact: impact,
    evidence: finding.evidence,
    concrete_fix: finding.concrete_fix ?? options[0]?.summary ?? "Apply a constitution-aligned hierarchy or token change.",
    resolution_options: options,
    source: finding.source,
    viewport: finding.viewport,
  };
}

function defaultImpact(principleId: string): string {
  switch (principleId) {
    case "a11y.contrast.aa":
      return "low-contrast text is hard to read and slows task completion.";
    case "a11y.contrast.needs-visual-check":
      return "text over imagery or gradients may be unreadable even when the CSS background color looks fine.";
    case "layout.occlusion":
      return "a sticky header, cookie banner, or floating widget is covering a heading, input, or CTA.";
    case "layout.mobile-spacing":
      return "tight mobile spacing makes adjacent controls easy to mis-tap.";
    case "a11y.target-size":
      return "undersized controls increase mis-taps and make the primary action harder to hit.";
    case "layout.horizontal-overflow":
      return "horizontal scrolling hides content and breaks the expected page scan.";
    case "layout.text-clip":
      return "clipped labels hide the information needed to choose the next action.";
    case "layout.overlap-interactive":
      return "overlapping controls make the intended action ambiguous and error-prone.";
    case "color.saturated-hue-budget":
      return "too many saturated hues compete for attention and flatten priority.";
    case "color.entropy":
      return "a noisy palette raises cognitive load before the primary task is even visible.";
    case "chrome.header-overload":
      return "an overloaded header delays finding the primary action.";
    case "attention.single-high":
      return "multiple high-attention elements split focus away from the primary task.";
    case "attention.competing-cta":
      return "competing primary CTAs make the next step unclear.";
    case "attention.weak-primary-cta":
      return "the expected primary action is visually weaker than surrounding chrome.";
    case "attention.noisy-chrome":
      return "chrome is louder than content, so the task surface is harder to parse.";
    case "type.min-size":
      return "undersized type reduces readability, especially in dense triage work.";
    case "density.budget":
      return "the screen is denser than the team's budget, which slows scanning.";
    case "a11y.keyboard-access":
      return "a pointer-only row hides the primary open action from keyboard and switch users.";
    case "a11y.focus-visible":
      return "keyboard users cannot see which control is focused, so the next action is a guess.";
    case "a11y.focus-trap":
      return "keyboard focus gets stuck, blocking the rest of the workflow.";
    case "a11y.form-label":
      return "an unlabeled field makes the required input ambiguous and error-prone.";
    case "a11y.form-error":
      return "a failed submit without error feedback leaves the user unsure what to fix.";
    case "a11y.button-state":
      return "a disabled or loading button that looks active invites a dead click.";
    case "a11y.modal-backdrop":
      return "an overlay without a backdrop leaves background actions looking available.";
    case "a11y.modal-escape":
      return "a dialog that ignores Escape traps the user in a side flow.";
    case "a11y.modal-focus":
      return "focus escaping an open dialog sends keyboard users back into inert page chrome.";
    case "a11y.modal-semantics":
      return "an overlay that opens without dialog semantics is invisible to assistive tech and skips modal keyboard checks.";
    case "layout.clipped-control":
      return "a row action sits past the visible edge of a horizontal scroller, so the next step is easy to miss.";
    case "layout.hidden-panel":
      return "navigation or inspector content disappears on a small screen with no way back to it.";
    case "scheme.no-dark-adapt":
      return "dark-mode users still get a light canvas, so the requested scheme never actually applies.";
    case "scheme.light-surface":
      return "a hardcoded light card or input keeps unreadable text after the page switches to dark.";
    case "scheme.dark-logo":
      return "a dark logo or icon disappears into the dark background and the brand mark is lost.";
    case "scheme.contrast-regression":
      return "text that was readable in light mode fails contrast only after the dark scheme is applied.";
    case "layout.reflow-overflow":
      return "200% zoom forces horizontal scrolling, which breaks WCAG reflow.";
    case "layout.reflow-overlap":
      return "zoomed navigation items collide, so the next destination is hard to hit.";
    case "layout.reflow-clip":
      return "a zoomed control or dialog is clipped, hiding the action the user needs.";
    case "layout.reflow-cta":
      return "the primary CTA disappears at 200% zoom, blocking the main task.";
    case "rtl.align-left":
      return "Arabic, Hebrew, or Urdu copy stays left-aligned, so the reading start edge is wrong.";
    case "rtl.overflow-left":
      return "content leaks past the left edge in an RTL layout, hiding the start of the scan.";
    case "rtl.physical-spacing":
      return "physical left padding or margin collides with RTL form chrome and icon placement.";
    case "rtl.unmirrored-icon":
      return "a directional arrow still points the LTR way, so next/back meaning flips.";
    case "rtl.bidi-clip":
      return "a Latin URL or number clips inside an RTL container, hiding the mixed-direction string.";
    case "rtl.bidi-mix":
      return "a Latin URL or phrase inside Arabic/Urdu copy can jump to the wrong edge and break the reading order.";
    case "motion.reduced-animation":
      return "motion keeps running after the user asked for reduced motion, which can trigger vestibular discomfort.";
    case "motion.autoplay-video":
      return "autoplaying video ignores prefers-reduced-motion and keeps moving without consent.";
    case "layout.cls":
      return "late content shifts the page under the cursor, so the intended CTA moves after first paint.";
    case "judgment.salience.flat-hierarchy":
      return "two or more actions share the top of the salience field, so the next step is a coin flip.";
    case "judgment.lattice.off-grid":
      return "off-grid spacing reads as jitter and makes the layout feel unconsidered.";
    case "judgment.lattice.rail-fragmentation":
      return "too many left edges break the alignment rails the eye uses to scan sibling blocks.";
    case "judgment.type.inversion":
      return "a lower heading or body style outweighs a higher one, so the reading order is inverted.";
    case "judgment.type.sprawl":
      return "too many type styles raise scanning cost before the primary task is clear.";
    case "judgment.friction.hick":
      return "too many visible choices at once slow the decision the persona came to make.";
    case "judgment.friction.fitts":
      return "the primary target is small or far, so the transition costs extra pointing time.";
    case "judgment.friction.chrome-ratio":
      return "chrome occupies more pixels than the task surface, so content is harder to find.";
    case "judgment.friction.form-fields":
      return "too many fields on one step raise error rates and abandonment.";
    case "judgment.topology.dead-end":
      return "a screen with no way forward or back strands the user.";
    case "judgment.topology.diameter":
      return "the navigation graph is deeper than the archetype budget, so orientation costs extra hops.";
    case "judgment.topology.deep-primary":
      return "the primary action sits too many screens from entry.";
    case "judgment.gestalt.separation":
    case "judgment.gestalt.detached-label":
      return "related items no longer group, so labels and cards take extra scanning.";
    case "judgment.balance.lopsided":
    case "judgment.balance.dead-void":
      return "visual mass piles into one region and leaves a dead void the eye still has to search.";
    case "judgment.color.semantic-collision":
    case "judgment.color.accent-competition":
      return "accent color stops meaning one thing, so destructive and primary actions collide.";
    case "judgment.type.measure":
    case "judgment.type.line-height":
    case "judgment.type.heading-bind":
      return "reading cadence breaks: lines run too long, too tight, or headings detach from their section.";
    case "judgment.clutter.density":
    case "judgment.clutter.nesting":
      return "box edges multiply until the content sits inside visual noise.";
    case "judgment.safety.destructive-adjacent":
    case "judgment.safety.focus-delta":
      return "a destructive neighbor or invisible focus ring makes the next action unsafe.";
    case "judgment.brand.slop":
      return "generic generated chrome — glow, pills, identical cards — hides the real hierarchy.";
    case "judgment.grab.corner-anchor":
    case "judgment.grab.scan-rail":
    case "judgment.grab.saccade":
    case "judgment.grab.parafoveal":
    case "judgment.grab.figure-ground":
    case "judgment.grab.icon-align":
    case "judgment.grab.thumb-zone":
    case "judgment.grab.ellipsis":
      return "the eye has to hunt: text is unanchored, the scan path zig-zags, or a boundary dissolves.";
    case "judgment.coupled.decision-paralysis":
    case "judgment.coupled.visual-soup":
    case "judgment.coupled.misclick-hazard":
    case "judgment.coupled.hierarchy-collapse":
      return "two weak signals amplify each other into a coupled failure the isolated metrics understate.";
    case "judgment.uncanny.false-bottom":
    case "judgment.uncanny.prison-bar":
    case "judgment.uncanny.spacing-inversion":
    case "judgment.uncanny.false-affordance":
    case "judgment.uncanny.invisible-affordance":
    case "judgment.uncanny.hover-jitter":
    case "judgment.uncanny.headline-orphan":
    case "judgment.uncanny.nested-scroll":
      return "the screen feels slightly wrong: the fold lies, borders shout, spacing groups the wrong things, or a control does not look clickable.";
    case "judgment.physics.colorblind-channel":
    case "judgment.physics.chroma-popout":
    case "judgment.physics.elevation-monotonicity":
    case "judgment.physics.halation":
      return "brand color, elevation, or contrast physics fight pre-attentive vision, including for color-deficient and dark-mode readers.";
    case "judgment.product.drift":
    case "judgment.product.invariant-conflict":
      return "a locked product choice drifted on this screen, or the lock itself violates a measurable invariant.";
    default:
      return "the current presentation makes the primary workflow harder than it needs to be.";
  }
}

export function resolutionOptionsFor(
  principleId: string,
  selector: string | null,
  markId: number | null,
  config: UxConfig,
): ResolutionOption[] {
  const accent = config.preset === "adobe-spectrum" ? "spectrum-accent / --spectrum-blue-900" : "one restrained accent token";
  const target = selector ?? "the cited element";

  const option = (
    id: string,
    summary: string,
    kind: ResolutionOption["change"]["kind"],
    suggestion: string,
    tradeoff: string,
  ): ResolutionOption => ({
    id,
    summary,
    selector,
    mark_id: markId,
    change: { kind, suggestion },
    tradeoff,
  });

  switch (principleId) {
    case "a11y.contrast.aa":
      return [
        option(
          "contrast-raise-fg",
          `Raise foreground contrast on ${target} to at least ${config.budgets.min_contrast}:1.`,
          "token",
          `Set color to a text token that meets ${config.budgets.min_contrast}:1 on the effective background, e.g. near-black on light surfaces.`,
          "Darker text can feel heavier; keep secondary copy one step quieter only if it still clears the contrast floor.",
        ),
        option(
          "contrast-raise-bg",
          `Lighten or darken the surface behind ${target} instead of changing the label color.`,
          "css",
          "Adjust background-color / surface token so the existing text color clears AA.",
          "Changing the surface can ripple into neighboring cards and selected states.",
        ),
      ];
    case "a11y.target-size":
      return [
        option(
          "target-min-box",
          `Increase the hit box of ${target} to at least ${config.budgets.min_touch_target}×${config.budgets.min_touch_target}px.`,
          "css",
          `min-width/min-height: ${config.budgets.min_touch_target}px; padding to match the density tier.`,
          "Larger targets consume header/toolbar space and may wrap compact toolbars.",
        ),
        option(
          "target-padding",
          `Keep the icon size and expand padding around ${target}.`,
          "layout",
          "Add invisible padding or a larger button chrome while leaving the glyph at 16px.",
          "Visual density stays similar, but alignment with neighboring icons needs a recheck.",
        ),
      ];
    case "layout.horizontal-overflow":
      return [
        option(
          "overflow-constrain",
          "Constrain overflowing children to the viewport width.",
          "layout",
          "max-width: 100%; min-width: 0 on flex/grid children; overflow-wrap: anywhere on long strings.",
          "Aggressive wrapping can make tables or code samples harder to scan.",
        ),
        option(
          "overflow-scroll-region",
          "If the overflow is intentional (wide table), isolate it in a labeled scroll region.",
          "layout",
          "Wrap the wide region in overflow-x: auto and keep the page itself from scrolling horizontally.",
          "Inner scroll is easy to miss on touch devices without a visible cue.",
        ),
      ];
    case "layout.text-clip":
      return [
        option(
          "clip-unwrap",
          `Allow ${target} to wrap or grow instead of clipping.`,
          "css",
          "white-space: normal; overflow: visible; remove fixed heights that cut glyphs.",
          "Wrapping increases row height and can push the primary CTA below the fold.",
        ),
        option(
          "clip-disclose",
          `Keep truncation on ${target} but expose the full string via title/aria and a tooltip.`,
          "content",
          "Retain ellipsis only with an accessible full-text disclosure.",
          "Truncation still hides information at a glance for the persona.",
        ),
      ];
    case "layout.overlap-interactive":
      return [
        option(
          "overlap-reflow",
          "Reflow overlapping controls into a single row or stack with gap.",
          "layout",
          "Use flex/grid with gap and remove absolute positioning that collides hit boxes.",
          "Reflow can change the visual order the persona already learned.",
        ),
      ];
    case "color.saturated-hue-budget":
      return [
        option(
          "hue-neutral-chrome",
          "Move chrome, cards, and secondary buttons onto neutral surfaces; keep one accent.",
          "token",
          `Replace extra saturated fills with neutral tokens and reserve ${accent} for the primary CTA.`,
          "The UI becomes quieter; status colors must then rely on iconography or labels, not hue alone.",
        ),
        option(
          "hue-status-only",
          "Keep semantic status hues only where they encode state, not decoration.",
          "hierarchy",
          "Limit saturated color to the primary CTA plus at most one status role.",
          "Teams that used color as decoration will need another way to group content.",
        ),
      ];
    case "color.entropy":
      return [
        option(
          "entropy-quantize",
          "Collapse near-duplicate colors onto the existing neutral + accent ramps.",
          "token",
          "Map ad-hoc hex values to surface, border, text, and accent tokens.",
          "Some illustrative color may be lost; confirm marketing moments still have enough emphasis.",
        ),
      ];
    case "chrome.header-overload":
      return [
        option(
          "header-overflow-menu",
          "Keep 1 primary header action and move the rest into an overflow menu.",
          "hierarchy",
          "Header shows search + primary CTA; remaining actions go under a More menu.",
          "Secondary actions take one extra click.",
        ),
        option(
          "header-quiet-icons",
          "Convert extra header buttons to quiet icon buttons with a single accent CTA.",
          "hierarchy",
          "Use ghost/icon treatments for utilities; keep one filled primary.",
          "Icon-only actions need accessible names and may be less discoverable for novices.",
        ),
      ];
    case "attention.single-high":
    case "attention.competing-cta":
      return [
        option(
          "cta-one-primary",
          "Keep one filled primary CTA and demote the others to secondary/ghost.",
          "hierarchy",
          "Primary: filled accent. Secondary: neutral border or text button. Remove extra filled colors.",
          "Demoted actions are slightly less discoverable; label them clearly.",
        ),
        option(
          "cta-relocate",
          "Move competing actions into the relevant content region or overflow, leaving one page-level primary.",
          "layout",
          "Page-level primary stays in the main region; local actions sit next to the object they affect.",
          "Local actions require the persona to look at the object first.",
        ),
        option(
          "cta-group",
          "If the actions are one decision, group them as a single high-attention cluster with one default.",
          "hierarchy",
          "Use a split button or button group with one emphasized default action.",
          "A group still occupies attention; do not add a second cluster elsewhere.",
        ),
      ];
    case "attention.weak-primary-cta":
      return [
        option(
          "cta-promote",
          `Promote the workflow CTA${workflowLabel(config)} with fill, size, and placement in the primary region.`,
          "hierarchy",
          "Use the accent fill, 32px+ height, and place it in the main task area rather than chrome.",
          "A stronger CTA can overpower content if a second filled button remains.",
        ),
        option(
          "cta-quiet-chrome",
          "Leave the CTA as-is and quiet competing chrome so the CTA wins by contrast.",
          "hierarchy",
          "Reduce header/nav saturation, shadow, and weight.",
          "If the CTA itself is low-contrast, quieting chrome will not be enough.",
        ),
      ];
    case "attention.noisy-chrome":
      return [
        option(
          "chrome-neutral",
          "Restyle header/sidebar to neutral surfaces and regular weight.",
          "token",
          "Chrome uses surface/border tokens; only the selected nav item gets a quiet indicator.",
          "Selected-state wayfinding must remain visible without becoming a second primary.",
        ),
      ];
    case "type.min-size":
      return [
        option(
          "type-raise",
          `Raise text on ${target} to at least ${config.budgets.min_font_size}px.`,
          "css",
          `font-size: ${config.budgets.min_font_size}px or the next type-scale step.`,
          "Larger type can wrap compact tables.",
        ),
      ];
    case "a11y.contrast.needs-visual-check":
      return [
        option(
          "contrast-scrim",
          `Add a scrim or solid surface behind ${target} and re-check contrast visually.`,
          "css",
          "Place text on a semi-opaque surface token instead of directly on the photo/gradient.",
          "A scrim can mute the hero image; keep it only behind the text block.",
        ),
      ];
    case "layout.occlusion":
      return [
        option(
          "occlusion-offset",
          `Offset ${target} or dismiss/collapse the overlapping chrome.`,
          "layout",
          "Add scroll padding / sticky offset, or make the banner non-overlapping.",
          "Reserving space for the banner reduces above-the-fold content.",
        ),
      ];
    case "layout.mobile-spacing":
      return [
        option(
          "mobile-gap",
          "Increase the gap between adjacent mobile controls to at least 8px.",
          "layout",
          "Use the spacing scale between touch targets.",
          "More gap can wrap toolbars onto a second row.",
        ),
      ];
    case "density.budget":
      return [
        option(
          "density-space",
          "Increase gap and reduce simultaneous chrome so the density budget is met.",
          "layout",
          "Use the preset spacing scale; collapse secondary panels.",
          "More whitespace can push content below the fold on short viewports.",
        ),
      ];
    case "a11y.keyboard-access":
      return [
        option(
          "keyboard-row",
          `Make ${target} a button or give it tabindex="0" and Enter/Space activation.`,
          "layout",
          "Prefer a real button or link inside the row; otherwise add tabindex, role, and keyboard handlers.",
          "A focusable row adds a tab stop; keep the accessible name equal to the visible project title.",
        ),
      ];
    case "a11y.focus-visible":
      return [
        option(
          "focus-ring",
          `Add a :focus-visible ring on ${target}.`,
          "css",
          "Use outline or box-shadow on :focus-visible; do not rely on color alone.",
          "A strong ring can feel loud on dense toolbars; keep it 2px and tokenized.",
        ),
      ];
    case "a11y.focus-trap":
      return [
        option(
          "focus-release",
          `Restore sequential Tab order around ${target}.`,
          "layout",
          "Remove key handlers that cancel Tab, and keep only intentional modal traps.",
          "Fixing a trap can change shortcut behavior power users rely on.",
        ),
      ];
    case "a11y.form-label":
      return [
        option(
          "form-label",
          `Associate a visible label with ${target}.`,
          "copy",
          "Add <label for> or aria-labelledby; placeholder text is not a label.",
          "Visible labels take vertical space in compact forms.",
        ),
      ];
    case "a11y.form-error":
      return [
        option(
          "form-error",
          `Show error feedback for ${target} and set aria-invalid.`,
          "copy",
          "On invalid submit, set aria-invalid and render a nearby error message.",
          "Inline errors add layout shift; reserve space or use a live region.",
        ),
      ];
    case "a11y.button-state":
      return [
        option(
          "button-state",
          `Make the disabled/loading state of ${target} visually and programmatically clear.`,
          "css",
          "Lower opacity, set aria-disabled/aria-busy, and change the accessible name while loading.",
          "Stronger disabled styling can reduce perceived affordance of nearby actions.",
        ),
      ];
    case "a11y.modal-backdrop":
      return [
        option(
          "modal-backdrop",
          "Add a backdrop that occludes the page behind the open overlay.",
          "layout",
          "Render a fixed scrim and mark the dialog aria-modal=true.",
          "A scrim hides useful background context during lightweight menus.",
        ),
      ];
    case "a11y.modal-escape":
      return [
        option(
          "modal-escape",
          "Close the overlay on Escape and restore focus to the trigger.",
          "layout",
          "Listen for Escape, close the dialog, and return focus to the opener.",
          "Escape-to-close can conflict with nested in-dialog editors.",
        ),
      ];
    case "a11y.modal-focus":
      return [
        option(
          "modal-focus",
          "Contain Tab focus inside the open dialog until it closes.",
          "layout",
          "Move focus into the dialog on open and wrap Tab at the ends.",
          "A strict trap is wrong for non-modal popovers.",
        ),
      ];
    case "a11y.modal-semantics":
      return [
        option(
          "modal-semantics",
          "Mark the opened overlay as a dialog and move focus into it.",
          "layout",
          "Use role=\"dialog\" aria-modal=\"true\" or a native <dialog>, then focus the first field.",
          "A non-modal popover should stay a popover; only command palettes and blocking sheets need dialog semantics.",
        ),
      ];
    case "layout.clipped-control":
      return [
        option(
          "clipped-control",
          `Keep ${target} inside the visible canvas, or collapse lower-priority columns before the action column.`,
          "layout",
          "Drop the table min-width, stack secondary columns, or pin the action column.",
          "A pinned action column uses horizontal space that dense telemetry tables want.",
        ),
      ];
    case "layout.hidden-panel":
      return [
        option(
          "hidden-panel-toggle",
          `Keep ${target} reachable on a mobile viewport.`,
          "layout",
          "Add a visible Menu or Inspector button with aria-expanded, or restack the panel below the main content.",
          "A persistent mobile panel can crowd the primary task; a sheet is usually enough.",
        ),
      ];
    case "scheme.no-dark-adapt":
      return [
        option(
          "scheme-adapt",
          "Add prefers-color-scheme tokens so the canvas, text, and chrome switch together.",
          "token",
          "Drive background/foreground from scheme tokens instead of hardcoded light hex values.",
          "A full dark theme needs QA on illustrations and charts.",
        ),
      ];
    case "scheme.light-surface":
      return [
        option(
          "scheme-surface",
          `Retokenize ${target} so the surface and text invert together in dark mode.`,
          "token",
          "Replace hardcoded white fills with surface tokens and keep text contrast ≥ 4.5:1.",
          "Keeping a light card in dark mode is fine only if the text stays dark and readable.",
        ),
      ];
    case "scheme.dark-logo":
      return [
        option(
          "scheme-logo",
          `Swap ${target} to a light mark or add a contrasting plate in dark mode.`,
          "css",
          "Use a dark-scheme logo asset or currentColor so the mark stays visible.",
          "A second logo asset adds maintenance.",
        ),
      ];
    case "scheme.contrast-regression":
      return [
        option(
          "scheme-contrast",
          `Raise dark-mode contrast on ${target} to the same floor as light mode.`,
          "token",
          "Give dark-scheme text/background pairs their own tokens instead of inheriting light values.",
          "Brighter dark-mode text can feel harsher on OLED screens.",
        ),
      ];
    case "layout.reflow-overflow":
      return [
        option(
          "reflow-wrap",
          "Let the layout wrap or stack so 200% zoom does not create horizontal scroll.",
          "layout",
          "Replace fixed page widths with max-width and wrapping flex/grid.",
          "Wrapping can increase page length.",
        ),
      ];
    case "layout.reflow-overlap":
      return [
        option(
          "reflow-nav",
          "Allow header/nav items to wrap or collapse before they overlap at 200% zoom.",
          "layout",
          "Use a wrapping nav or a menu button once items no longer fit.",
          "A collapsed menu adds one extra tap.",
        ),
      ];
    case "layout.reflow-clip":
      return [
        option(
          "reflow-clip",
          `Keep ${target} fully visible and unclipped at 200% zoom.`,
          "layout",
          "Remove fixed widths/overflow hidden that crop controls after zoom.",
          "Unclipping can reflow nearby content.",
        ),
      ];
    case "layout.reflow-cta":
      return [
        option(
          "reflow-cta",
          `Keep the primary CTA ${target} visible in the reflow viewport.`,
          "layout",
          "Avoid absolute positioning that pushes the CTA off-canvas when zoomed.",
          "A sticky CTA can cover content if not given reserved space.",
        ),
      ];
    case "rtl.align-left":
      return [
        option(
          "rtl-align-start",
          `Replace hardcoded left alignment on ${target} with text-align: start.`,
          "css",
          "Use text-align: start (or end) so Arabic/Hebrew/Urdu copy follows dir=rtl.",
          "A few LTR islands such as code samples may still want text-align: left plus dir=ltr.",
        ),
        option(
          "rtl-dir-auto",
          `Set dir="auto" on mixed ${target} strings and keep alignment logical.`,
          "css",
          "dir=\"auto\" plus text-align: start lets the first strong character choose the paragraph direction.",
          "dir=auto can surprise layouts that assumed a single page direction.",
        ),
      ];
    case "rtl.overflow-left":
      return [
        option(
          "rtl-overflow-logical",
          "Constrain the RTL layout with logical insets so nothing paints past the left edge.",
          "layout",
          "Replace left/right offsets with inset-inline-start/end; max-width: 100%; overflow-x: clip on the page shell.",
          "Clipping overflow can hide a wide table unless that table gets its own scroll region.",
        ),
      ];
    case "rtl.physical-spacing":
      return [
        option(
          "rtl-logical-spacing",
          `Swap physical left spacing on ${target} for logical properties.`,
          "css",
          "Use padding-inline-start / margin-inline-start instead of padding-left / margin-left.",
          "Logical properties need a dir on the ancestor; a missing dir keeps LTR spacing.",
        ),
        option(
          "rtl-icon-slot",
          `Reserve the inline-start icon slot on ${target} instead of a fixed left pad.`,
          "layout",
          "Place the search/clear icon with inset-inline-start and pad with padding-inline-start.",
          "Icon mirroring still needs a separate RTL transform for directional glyphs.",
        ),
      ];
    case "rtl.unmirrored-icon":
      return [
        option(
          "rtl-mirror-icon",
          `Mirror the directional icon on ${target} in RTL.`,
          "css",
          "[dir=rtl] .icon-arrow { transform: scaleX(-1); } or swap to a logical chevron asset.",
          "Mirroring a brand mark or play icon is wrong; only flip directional arrows.",
        ),
      ];
    case "rtl.bidi-mix":
      return [
        option(
          "rtl-bidi-mix-isolate",
          `Isolate the Latin run inside ${target} with <bdi> or dir=auto.`,
          "content",
          "Wrap URLs, verse numbers, and Latin phrases in <bdi dir=\"ltr\"> so they keep their own direction.",
          "Isolates add markup; keep them on mixed strings only.",
        ),
      ];
    case "rtl.bidi-clip":
      return [
        option(
          "rtl-bidi-unwrap",
          `Stop clipping mixed Latin/URL text on ${target}.`,
          "css",
          "Allow wrap, or set dir=\"auto\" and unicode-bidi: plaintext so the URL keeps its own direction.",
          "Unclipping can lengthen dense RTL cards.",
        ),
        option(
          "rtl-bidi-isolate",
          `Isolate the Latin run inside ${target} with <bdi> or dir=ltr.`,
          "content",
          "Wrap URLs and numbers in <bdi> / dir=\"auto\" so truncation does not eat the Latin start.",
          "Isolates add markup; keep them on mixed strings only.",
        ),
      ];
    case "motion.reduced-animation":
      return [
        option(
          "motion-reduce-query",
          `Stop the animation on ${target} under prefers-reduced-motion: reduce.`,
          "css",
          "@media (prefers-reduced-motion: reduce) { animation: none; transition-duration: 0.01ms; }",
          "Removing motion can drop a loading affordance; keep a static progress label.",
        ),
      ];
    case "motion.autoplay-video":
      return [
        option(
          "motion-pause-video",
          `Do not autoplay ${target} when the user prefers reduced motion.`,
          "layout",
          "Omit autoplay, or pause() when matchMedia('(prefers-reduced-motion: reduce)').matches.",
          "A poster frame needs a visible play control so the video is still reachable.",
        ),
      ];
    case "layout.cls":
      return [
        option(
          "cls-reserve-space",
          `Reserve space for the shifting element ${target} before it loads.`,
          "layout",
          "Set width/height or aspect-ratio on images and banners; insert late UI below the fold or in a reserved slot.",
          "Reserved empty slots can look sparse until the late content arrives.",
        ),
        option(
          "cls-avoid-insert",
          "Do not inject banners above an existing CTA after first paint.",
          "layout",
          "Render the banner in the initial HTML or overlay it without pushing the CTA.",
          "Overlays can occlude content if they are not given a reserved inset.",
        ),
      ];
    case "judgment.salience.flat-hierarchy":
      return [
        option(
          "salience-one-primary",
          "Give one action the high-salience treatment and quiet the rest.",
          "hierarchy",
          "Keep one filled accent CTA; demote siblings to quiet/outline styles.",
          "A single primary action can hide a second business goal that still matters.",
        ),
      ];
    case "judgment.lattice.off-grid":
      return [
        option(
          "lattice-snap-8",
          "Snap spacing and alignment to the inferred 4/8 px lattice.",
          "layout",
          "Round padding, gap, and offsets to the nearest grid step.",
          "Snapping can slightly change optical alignment of icons.",
        ),
      ];
    case "judgment.lattice.rail-fragmentation":
      return [
        option(
          "lattice-share-rails",
          "Align sibling blocks to a shared left rail.",
          "layout",
          "Use one content inset for headings, fields, and cards in the same column.",
          "A shared rail can make nested cards look less indented.",
        ),
      ];
    case "judgment.type.inversion":
      return [
        option(
          "type-restore-order",
          "Restore monotonic type: H1 > H2 > H3 > body > meta.",
          "hierarchy",
          "Increase the higher semantic level or reduce the lower one until t = fontSize × fontWeight^0.35 × contrast is ordered.",
          "A louder H1 uses vertical space the body wanted.",
        ),
      ];
    case "judgment.type.sprawl":
      return [
        option(
          "type-collapse-styles",
          "Collapse decorative type styles onto the existing scale.",
          "token",
          "Reuse the H1/H2/body/meta tokens instead of one-off sizes and weights.",
          "Fewer styles can make marketing pages feel quieter.",
        ),
      ];
    case "judgment.friction.hick":
      return [
        option(
          "hick-reduce-choices",
          "Reduce visible choices in the overloaded action group.",
          "hierarchy",
          "Keep the primary path visible and disclose secondary actions.",
          "Disclosure adds a step for infrequent actions.",
        ),
      ];
    case "judgment.friction.fitts":
      return [
        option(
          "fitts-enlarge-target",
          "Enlarge the primary target or move it closer to the start of the scan.",
          "layout",
          "Increase min-width/min-height and place the CTA on the primary reading path.",
          "A larger CTA consumes space around secondary actions.",
        ),
      ];
    case "judgment.friction.chrome-ratio":
      return [
        option(
          "chrome-shrink",
          "Reduce persistent chrome so content owns more pixels.",
          "layout",
          "Shorten the header, collapse secondary toolbars, or move chrome into overflow.",
          "Less chrome can hide orientation cues.",
        ),
      ];
    case "judgment.friction.form-fields":
      return [
        option(
          "form-split-steps",
          "Split the form so each step stays within the field budget.",
          "layout",
          "Group related fields into sequential steps with a clear primary CTA.",
          "More steps add navigation; fewer fields per step reduce errors.",
        ),
      ];
    case "judgment.topology.dead-end":
      return [
        option(
          "topology-add-return",
          "Add a return path or a forward action on the dead-end screen.",
          "hierarchy",
          "Provide Back, breadcrumb, or the next primary action.",
          "Extra chrome on a terminal screen can clutter a confirmation state.",
        ),
      ];
    case "judgment.topology.diameter":
      return [
        option(
          "topology-shorten-diameter",
          "Shorten the longest navigation path.",
          "hierarchy",
          "Promote a deep destination or add a shortcut from entry.",
          "Shortcuts can crowd the entry screen.",
        ),
      ];
    case "judgment.topology.deep-primary":
      return [
        option(
          "topology-promote-primary",
          "Move the primary action closer to entry.",
          "hierarchy",
          "Surface the primary CTA on an earlier screen or add a direct entry point.",
          "Promoting one action can bury another journey.",
        ),
      ];
    case "judgment.gestalt.separation":
    case "judgment.gestalt.detached-label":
    case "judgment.balance.lopsided":
    case "judgment.balance.dead-void":
    case "judgment.color.semantic-collision":
    case "judgment.color.accent-competition":
    case "judgment.type.measure":
    case "judgment.type.line-height":
    case "judgment.type.heading-bind":
    case "judgment.clutter.density":
    case "judgment.clutter.nesting":
    case "judgment.safety.destructive-adjacent":
    case "judgment.safety.focus-delta":
    case "judgment.brand.slop":
    case "judgment.grab.corner-anchor":
    case "judgment.grab.scan-rail":
    case "judgment.grab.saccade":
    case "judgment.grab.parafoveal":
    case "judgment.grab.figure-ground":
    case "judgment.grab.icon-align":
    case "judgment.grab.thumb-zone":
    case "judgment.grab.ellipsis":
    case "judgment.coupled.decision-paralysis":
    case "judgment.coupled.visual-soup":
    case "judgment.coupled.misclick-hazard":
    case "judgment.coupled.hierarchy-collapse":
    case "judgment.uncanny.false-bottom":
    case "judgment.uncanny.prison-bar":
    case "judgment.uncanny.spacing-inversion":
    case "judgment.uncanny.false-affordance":
    case "judgment.uncanny.invisible-affordance":
    case "judgment.uncanny.hover-jitter":
    case "judgment.uncanny.headline-orphan":
    case "judgment.uncanny.nested-scroll":
    case "judgment.physics.colorblind-channel":
    case "judgment.physics.chroma-popout":
    case "judgment.physics.elevation-monotonicity":
    case "judgment.physics.halation":
    case "judgment.product.drift":
    case "judgment.product.invariant-conflict":
      return [
        option(
          "v12-restore-invariant",
          "Restore the cited mathematical invariant on the measured selector.",
          "layout",
          "Fix the fold peek, quiet the border, restore common-region spacing, add a click cue, lock hover metrics, rebalance chroma, or realign the locked Product/Brand Vector.",
          "A local geometric fix can change density or brand expression; re-check the 95/5 split after the edit.",
        ),
      ];
    default:
      return [
        option(
          "generic-constitution",
          "Align the cited element with the team constitution's hierarchy and tokens.",
          "hierarchy",
          "Prefer one primary action, neutral chrome, and tokenized color.",
          "A generic restyle can miss a local workflow constraint; re-check eyeline.config.yaml.",
        ),
      ];
  }
}

function workflowLabel(config: UxConfig): string {
  const cta = config.workflows[0]?.primary_cta;
  return cta ? ` "${cta}"` : "";
}
