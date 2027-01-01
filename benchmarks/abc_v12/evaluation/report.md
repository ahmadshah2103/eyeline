# abc-v12 head-to-head A/B/C evaluation

Uniform `eyeline` 12.0.0 audit of the Relay incident and on-call console. Three independently built arms, one critic, one protocol.

| Arm | Condition | Source branch | PR |
|---|---|---|---|
| A | Blind control: no design system, no `eyeline` | `cursor/abc-v12-arm-a-blind-b11b` | [#6](https://github.com/ahmadshah2103/eyeline/pull/6) |
| B | Vercel Geist design system, no `eyeline` | `cursor/arm-b-geist-relay-7543` | [#7](https://github.com/ahmadshah2103/eyeline/pull/7) |
| C | `eyeline` v12 only, zero outside design systems | `cursor/arm-c-eyeline-v12-5ad4` | [#8](https://github.com/ahmadshah2103/eyeline/pull/8) |

This evaluation PR commits only `benchmarks/abc_v12/evaluation/`. Arm source stayed in `/tmp/abc_eval/{arm_a,arm_b,arm_c}` and was not added to git.

## Protocol

1. Built `eyeline` v12 at the repo root (`npm install && npm run build`).
2. Checked out each arm, ran `npm install && npm run build`, and served with `npx vite preview --strictPort` on ports 4173 / 4174 / 4175.
3. Ran the same critic on every arm from the repo root, so every review loaded the same `eyeline.config.yaml`. Arm C’s own `eyeline.config.json` locks were **not** passed in. That keeps the comparison uniform and slightly harder for Arm C than its own iteration log.
4. CLI flag: v12 exposes `--deterministic-only`, not `--deterministic`. Reviews used `--deterministic-only --json`.
5. Viewports:
   - desktop light: `--viewport 1440x900`
   - desktop dark: `--viewport 1440x900` after clicking the in-app theme control
   - mobile light: `--viewport 390x844`
6. Dark passes launched with Playwright `colorScheme: light`, then clicked the theme toggle. Launching with `--color-scheme dark` already paints these apps dark via `prefers-color-scheme`, so the “Switch to dark mode” / “Dark theme” control is gone and the click fails. The dark JSON therefore records `color_scheme: light` even though the painted UI is dark. Scheme-parity checks that only run under `--color-scheme dark` were not part of this pass.
7. Navigation: `node dist/cli.js graph <url> --json --viewport 1440x900 --no-merge`.
8. Fresh Playwright screenshots of the incidents home, then a click-through of the five functional requirements with console/`pageerror` listeners.
9. Blocking = `critical` + `major`. Warnings = remaining severities, almost all `minor`.

Category mapping used for the quantitative table:

| Category | Principle prefixes |
|---|---|
| a11y | `a11y.*`, `type.min-size`, `scheme.*` |
| geometry | `layout.*`, `judgment.lattice.*`, `judgment.balance.*` |
| uncanny-feel | `judgment.uncanny.*` |
| brand-physics | `judgment.physics.*`, `judgment.color.*` |
| Gestalt | `judgment.gestalt.*` |
| AI-slop | `judgment.brand.*` |
| visual-grabbing | `judgment.grab.*` |
| hierarchy | `attention.*`, `judgment.salience.*`, `judgment.type.*`, `chrome.*`, `judgment.friction.*`, `judgment.clutter.*`, `density.*`, `color.*`, `judgment.coupled.*`, `judgment.safety.*`, `judgment.topology.*`, `judgment.product.*` |

Raw JSON: `raw/arm_{a,b,c}/`. Per-arm screenshots: `screenshots/arm_{a,b,c}/`. Functional log: `raw/functional.json`. Aggregates: `raw/summary.json`.

## Side-by-side screenshots

Desktop light, 1440×900:

![Arm A | Arm B | Arm C desktop light](screenshots/compare-desktop-light.png)

Desktop dark, 1440×900, after the in-app theme toggle:

![Arm A | Arm B | Arm C desktop dark](screenshots/compare-desktop-dark.png)

Mobile light, 390×844:

![Arm A | Arm B | Arm C mobile light](screenshots/compare-mobile-light.png)

## Functional verification

All three arms passed the five core requirements with no console errors or runtime exceptions.

| Requirement | Arm A | Arm B | Arm C |
|---|---|---|---|
| Incident list + search/filter | pass | pass | pass |
| Detail + timeline / update / reassign / status / destructive action | pass | pass | pass |
| On-call rotations + override | pass | pass | pass |
| Create incident with validation | pass | pass | pass |
| Light/dark + mobile | pass | pass | pass |
| Console / runtime errors | none | none | none |
| **Overall** | **pass** | **pass** | **pass** |

The functional bar is therefore tied. Differences below are judgment, craft, and critic coverage.

## Quantitative scoreboard

Totals across the three home-screen reviews (desktop light, desktop dark, mobile light).

| Metric | Arm A blind | Arm B Geist | Arm C eyeline |
|---|---:|---:|---:|
| Objective findings | 40 | 31 | **0** |
| Blocking findings | 24 | 12 | **0** |
| Warnings | 16 | 19 | **0** |
| a11y | 17 | 12 | **0** |
| geometry | 6 | 5 | **0** |
| uncanny-feel | 1 | 3 | **0** |
| brand-physics | 0 | 0 | 0 |
| Gestalt | 0 | 0 | 0 |
| AI-slop | 0 | 0 | 0 |
| visual-grabbing | 2 | 2 | **0** |
| hierarchy | 14 | 9 | **0** |
| `product_decisions[]` surfaced | 16 | 18 | 15 |
| Nav graph states | 6 | 3 | **8** |
| Nav graph edges | 24 | 8 | **38** |
| Nav graph dead-ends | 0 | 0 | 0 |
| Nav graph findings | 0 | 0 | 0 |
| Mean extract ms | 73.0 | 68.7 | 52.0 |
| Functional | pass | pass | pass |
| Inferred archetype | `form_flow` | `form_flow` | `app_dashboard` |

### Per-viewport findings

| Arm | Viewport | Findings | Blocking | Warnings | Extract ms | Decisions | Archetype |
|---|---|---:|---:|---:|---:|---:|---|
| A | desktop light | 14 | 9 | 5 | 71 | 5 | form_flow |
| A | desktop dark | 10 | 4 | 6 | 62 | 6 | form_flow |
| A | mobile light | 16 | 11 | 5 | 86 | 5 | form_flow |
| B | desktop light | 7 | 1 | 6 | 74 | 6 | form_flow |
| B | desktop dark | 8 | 2 | 6 | 75 | 6 | form_flow |
| B | mobile light | 16 | 9 | 7 | 57 | 6 | form_flow |
| C | desktop light | 0 | 0 | 0 | 60 | 5 | app_dashboard |
| C | desktop dark | 0 | 0 | 0 | 58 | 5 | app_dashboard |
| C | mobile light | 0 | 0 | 0 | 38 | 5 | app_dashboard |

### Category × viewport

| Arm / viewport | a11y | geometry | uncanny | brand-physics | Gestalt | AI-slop | grab | hierarchy |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| A desktop light | 7 | 2 | 0 | 0 | 0 | 0 | 1 | 4 |
| A desktop dark | 1 | 2 | 0 | 0 | 0 | 0 | 1 | 6 |
| A mobile light | 9 | 2 | 1 | 0 | 0 | 0 | 0 | 4 |
| B desktop light | 2 | 1 | 1 | 0 | 0 | 0 | 0 | 3 |
| B desktop dark | 2 | 1 | 1 | 0 | 0 | 0 | 0 | 4 |
| B mobile light | 8 | 3 | 1 | 0 | 0 | 0 | 2 | 2 |
| C all three | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |

Extract stayed well under 250 ms on every completed review. Judgment itself was 13–19 ms.

## What the critic actually fired

### Arm A — blind control

Desktop light is dominated by **contrast**. Six `a11y.contrast.aa` majors: SEV-2 / Acknowledged / All-hands pills at 3.35:1, SEV-3 at 4.05:1. Hue budget is 3 vs 2. Lattice residual is off the 4 px grid. Hick load 3.81 bits exceeds the `form_flow` budget of 3. Clutter and saccade warnings follow from the card list plus pill chrome.

Desktop dark drops the light-mode contrast failures and instead flags **flat attention**: five incident cards share the high-attention tier, salience dominance margin 1.0, competing CTAs. The cards are large filled buttons, so in dark mode they become a row of equal beacons.

Mobile adds four 80×38 scope tabs under the 44 px touch floor, keeps the contrast failures, and adds `judgment.uncanny.invisible-affordance`.

Graph: 6 states, 24 edges, 0 dead-ends, 0 findings. The extra states are Active / Recent / Archived / All tabs. Incident **detail never entered the graph**. Cards are in-page buttons; with `max-triggers` 8 the crawler spent its budget on tabs and primary nav.

### Arm B — Geist

Desktop light is the cleanest of the two non-eyeline arms: 7 findings, 1 blocking. The blocking item is Hick 3.17 bits on `form_flow`. Warnings: 11 px type, a 175×22 target, 20 alignment rails, clutter, decision-paralysis, and `invisible-affordance` on 7 table rows. Those rows are clickable `<tr>` elements with no underline, chevron, or persistent border cue.

Desktop dark adds a hue-budget major: Geist’s semantic pills (red / amber / blue) count as 3 saturated hues against a budget of 2.

Mobile is where Geist pays for density. Seven target-size majors (filters and theme control at 40 px, one 68×22 compact target), two occlusion majors because the last incident card sits under the bottom nav, plus thumb-zone, corner-anchor, and visual-soup warnings.

Graph: **3 states, 8 edges**. Hash routes for Incidents / On-call / New incident were found. Incident detail was **not** found. Desktop rows are pointer-clickable `<tr>` nodes, not links, so the crawler never opened a record. That 3-state graph is a critic coverage miss.

### Arm C — eyeline v12 only

Zero objective findings on all three home reviews. Five unlocked product decisions each time: audience, density, radius family, brand hue, primary CTA goal. Graph: 8 states, 38 edges, 0 dead-ends, 0 findings. Detail URLs are real links (`/incidents/INC-1842`, accessible name = incident title), so the crawler walked every seeded record.

This is the scoreboard win. It is also the expected outcome of iterating a UI against the same critic that later scores it.

## Visual and UX critique

The screenshots are the incidents home. Detail, on-call, and create were also opened during the functional pass; those observations are included here because a home-only reading would over-credit Arm C.

### Where Arm C closed the gap to Geist, and where it beat Geist on the critic

**Measurable accessibility and geometry.** Arm C is the only arm with AA-passing type, 44 px-class mobile targets, labeled filters, and no mobile occlusion. Geist’s mobile home still uses 40 px controls and lets the bottom nav cover the last card. Arm A’s pastel pills fail contrast in light mode. On the v12 constitution path, Arm C beat both.

**Navigation that a crawler and a keyboard user can follow.** Arm C uses real URLs, breadcrumbs, and `Open incident` links whose accessible name matches the detail H1. Arm A never changes the URL. Arm B uses hash routes for top-level pages, then hides record opening inside table rows. That is why Arm C is the only arm whose graph contains incident detail.

**Dark mode is a real theme, with elevation.** Arm C dark is a charcoal canvas with lighter cards, not a pure `#000` field. Geist dark is true black with hairline borders; it looks expensive, and it also produced the hue-budget finding. Arm A dark keeps the same card structure and loses the light-mode contrast failures.

**Primary CTA salience.** Arm C keeps a filled `New incident` button in the header on every screen. Arm A’s create action lives in the rail and is easy to miss next to the incident cards. Geist also has a strong black `New Incident` button; Arm C matched that job without borrowing Geist.

**Forms and labels.** Arm C labels every filter and field. Arm A visually hides the search label (`sr-only`) and relies on placeholders. Geist labels search via `aria-label` and keeps a compact toolbar. For an operator under time pressure, Arm C’s visible labels are the clearer form.

### Where Geist still looks more refined

**Scan density and information design.** Geist’s desktop home is an operations table: id, title, severity pill, service, status pill, owner chip, elapsed. Four metric tiles answer “how bad is it right now?” before the first row. Arm C’s home is a stack of spacious rows with severity and status as plain text. An on-call engineer can scan Geist faster. Arm C optimized for critic thresholds (spacious density, labeled fields, one chroma) and gave up the at-a-glance encoding that incident consoles actually use.

**Semantic color as a scanning channel.** Geist and Arm A both use colored severity/status pills. Arm C renders `SEV-1` and `Triggered` as uncolored text on the list, the detail facts, and mobile. That is quieter, and it also makes the most important bits harder to find. v12’s hue budget punishes extra saturated hues; Arm C appears to have responded by removing status chroma rather than by making status chroma pass contrast. That is a product miss the critic did not score.

**Craft of chrome.** Geist’s header is a single quiet bar: mark, wordmark, two text links, theme icon, one primary button. Type is tight, radii are small, borders are hairlines, dark mode is true black. Arm C’s header is a gray utility sentence plus two large buttons, a left rail, and a second `New incident` in that rail. Mobile Arm C then repeats `New incident` again under the top nav. The layout is correct and a bit bureaucratic. Geist looks like a finished product. Arm C looks like a carefully audited internal tool.

**Detail and on-call composition.** Geist detail uses a two-column record: actions and timeline on the left, facts and reassignment on the right, plus a SEV-1 banner. Arm C detail is a single column of white panels; response actions sit below the fold of a 1440×900 capture. Geist on-call uses a handoff table. Arm C on-call is three stacked cards with primary/secondary as body text. Both work. Geist is denser and more scannable.

**Table vs repeated row buttons.** Arm C’s `Open incident` button on every row is an affordance win and a clutter cost. Five identical buttons compete with the titles. Geist rows open on click; the cost is the invisible-affordance warning. A v13 critic should be able to say “one explicit open control is enough; repeating it on every row is noise” without forcing teams to hide the action.

**Mobile information architecture.** Geist mobile keeps severity pills and elapsed time on the card. Arm A keeps pills and a severity rail. Arm C mobile restates `Severity SEV-1`, `Status Triggered`, `Owner Maya Chen`, `Elapsed 47 min` as labeled lines, then adds `Open incident`. That is accessible and slow to scan. The first viewport shows one incident. Geist and Arm A show two.

### Where Arm A sits

Arm A is a competent first console: cards, rails, avatars, confirm dialogs, working flows. It is also the arm the critic punishes most, and the screenshots agree. Pastel pills fail contrast. Three saturated hues fight each other. Incident cards are large equal-weight buttons, so dark mode has no focal row. Mobile scope tabs are 38 px tall. The visual language is friendlier than Arm C and less disciplined than Geist. Blind generation without a design system or a critic produced a usable UI with ordinary a11y and hierarchy defects.

### Archetype confound

Arm A and Arm B were inferred as `form_flow`. Arm C was inferred as `app_dashboard`. `form_flow` uses a Hick budget of 3.0 bits and treats excess Hick as **major**. `app_dashboard` uses 4.2 bits and treats excess Hick as **minor**. Arm C’s sidebar plus real links is what flipped the hint (`inputs >= 3 && links < 25` → `form_flow`; sidebar → `app_dashboard`). Some of Arm C’s zero-finding result is real craft. Some of it is a looser threshold family. A paper-ready reading has to keep that confound visible. v13 should classify incident consoles as dashboards even when the filter bar has three selects, or should score Hick independently of that fork.

## Gaps for v13

These are the places this evaluation shows `eyeline` v12 still cannot see, even when the scoreboard says Arm C won.

1. **Critic Goodhart.** Arm C was built against v12 and scores 0. The screenshots still lose to Geist on scan density, status chroma, chrome quietness, and mobile information per viewport. A 0-finding screen is not yet a high-craft screen.
2. **Semantic status color.** Hue budget and chroma checks do not distinguish decorative rainbows from SEV-1 red that operators need. v13 should score *missing* severity encoding, not only excess hue.
3. **Repeated row CTAs.** Identical `Open incident` buttons on every row clear affordance checks and add clutter the current clutter metric did not flag on this sparse layout.
4. **Scan density for operations UIs.** Spacious labeled stacks pass. Dense tables with pills often fail target-size or hue checks. v13 needs an operations-console reading of density: compact is a feature when the task is triage.
5. **Archetype misclassification.** Three filter selects should not turn an incident dashboard into `form_flow`. Thresholds then diverge across arms that share a task.
6. **Graph coverage of non-link rows.** Arm B detail exists and works; the graph recorded 3 states because rows are `<tr onClick>`. Arm A detail exists; the graph recorded tabs instead. v13 crawl should treat pointer rows and card buttons as first-class triggers, with a higher trigger budget on list screens.
7. **Dark-scheme protocol vs in-app toggles.** `--color-scheme dark` and “click the theme button” are different experiments on apps that honor `prefers-color-scheme`. v13 CLI should support “toggle then audit as dark” without dropping scheme-parity checks.
8. **Below-the-fold primary work.** Arm C detail hides response actions under the first desktop viewport. Home-screen reviews never saw that. Multi-screen or scroll-aware audits belong in v13.
9. **Duplicate mobile CTAs.** Arm C mobile shows `New incident` in the nav and again as a header button. Salience checks passed. Duplicate primary actions are still a craft defect.
10. **Geist mobile occlusion and 40 px targets.** The critic *did* catch these. Geist is not a free pass. A design system still needs the same mobile floor.

## Conclusion

On the uniform v12 scoreboard, Arm C wins: 0 objective findings, 0 blocking findings, 8-state graph with detail coverage, functional pass. Arm B is second: far fewer blocking findings than Arm A, stronger visual craft, weaker mobile targets and a graph that missed detail. Arm A is the baseline: working product, ordinary contrast/target/hierarchy defects.

On the screenshots, Geist is still the most refined console. Arm C closed the measurable a11y and navigation gap without a design system, and it beat Geist on mobile occlusion and target size. It did not beat Geist on scan speed, status encoding, or chrome craft. Those remaining gaps are the v13 brief: score what operators scan, not only what the current invariants already know how to fail.

## Reproduction

```bash
# critic
npm install && npm run build

# arms live only in /tmp for this evaluation
# preview: npx vite preview --port 4173|4174|4175 --strictPort

node dist/cli.js review http://127.0.0.1:4173/ --deterministic-only --json --viewport 1440x900
node dist/cli.js review http://127.0.0.1:4173/ --deterministic-only --json --viewport 1440x900 --click '[aria-label="Switch to dark mode"]'
node dist/cli.js review http://127.0.0.1:4173/ --deterministic-only --json --viewport 390x844
node dist/cli.js graph http://127.0.0.1:4173/ --json --viewport 1440x900 --no-merge
```

Arm B uses the same theme selector as Arm A. Arm C uses `--click 'button:has-text("Dark theme")'`.
