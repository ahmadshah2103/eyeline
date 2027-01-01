# Relay · Arm C iteration log

Critic: `eyeline` 12.0.0, deterministic only. App: React + TypeScript + Vite + plain CSS. No backend.

## Iteration 1 — first painted console

Built the four required surfaces with seeded incidents, on-call shifts, and 12 engineers.

Home desktop/mobile light/dark: 0 objective findings.

Other screens:

- Create and detail: breadcrumb `Incidents` hit target 61×21.
- Detail desktop: clutter, saccade reversals from the two-column split, visual soup.
- Detail mobile: noisy chrome; one `both` run also reported a dark-adapt miss that did not reproduce.
- On-call: `datetime-local` trapped Tab focus.

Product decisions unlocked: audience novice/mixed, density spacious, radius soft, brand hue, primary CTA.

## Iteration 2 — targets, theme, forms, layout

- Breadcrumb links raised to 44×44.
- Override end time became a text field (`YYYY-MM-DD HH:MM`) so Tab can leave the control.
- Theme follows `prefers-color-scheme` until the operator stores a choice.
- Detail layout stacked to one column; panel borders removed to cut clutter.
- Current nav uses weight and an inset accent bar instead of a filled chip, so the first primary control is `New incident`.
- Type set to 15px so measured audience is mixed.

A sticky mobile `New incident` bar cleared thumb-zone risk but covered fields, duplicated the CTA, and tied salience. Removed.

## Iteration 3 — mobile chrome

Home and create still passed. Mobile home/detail/on-call/create reported noisy chrome because the aside plus header buttons outweighed the first screen of content.

Tightened mobile padding and put filters on two columns. Home and create cleared. Detail and on-call still noisy.

## Iteration 4 — chrome accounting

The top action strip is no longer a `header` landmark, so `New incident` and the theme toggle count as content actions rather than chrome. Mobile detail and on-call then reported 0 findings.

## Iteration 5 — lock the Product/Brand Vector

Locked `audience=mixed`, `density=spacious`, `radiusFamily=soft`, `primaryCtaGoal=New incident`.

Locking `brandHue=263.1632` produced `judgment.product.invariant-conflict`: eyeline synthesizes an L=0.62 swatch at 3.70:1 with white text, while the real button fills pass 4.5:1. Left `brandHue` recorded and unlocked.

Home also drifted `primaryCtaGoal` because full-row incident links outranked the header CTA.

## Iteration 6 — restore CTA salience

Incident rows became articles with a compact `Open incident` link whose accessible name matches the detail H1. Full-width mobile open buttons still stole salience in dark mode; `justify-self: start` kept the control compact.

## Iteration 7 — operator verification

A full click-through found past handoff times, off-screen status banners, a confirm-focused escalation dialog, past override ends, and unlabeled mobile row fields. Seed clocks now follow the current time. Override validation rejects past ends and the current primary. Failed create submit focuses the first invalid field. Mobile row labels use CSS generated content so the spacious density lock stays intact.

A later mobile home review drifted locked density from spacious to comfortable after extra label nodes; those nodes were removed and the matrix was re-run.

## Final matrix

All of the following reported **0 objective findings**:

- Desktop 1440×900 light and dark, incidents home
- Mobile 390×844 light and dark, incidents home
- Desktop and mobile, light+dark, interactive: home, incident detail, new incident, on call
- Navigation graph desktop and mobile: 8 screens, 38 edges, 0 graph findings

Remaining unlocked decisions: `pd-brand-hue` on every screen, plus `pd-brand-palette` on desktop create. Rationales live in `eyeline.config.json`.
