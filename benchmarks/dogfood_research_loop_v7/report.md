# eyeline v7 dogfood: research-loop desktop

Live audit of `https://github.com/ahmadshah2103/research-loop` (`desktop/`, `main`) with eyeline 7.0.0.

The app ran outside this repo, with a local mock daemon on `http://127.0.0.1:8765` and Vite on `http://127.0.0.1:1420`.

The mock has two modes. `empty` returns no projects and no configured LLM keys, which is the only way to reach first-run (`mode === "live"` and no Gemini/OpenAI key). `populated` returns four projects, telemetry, sources, blockers, and one pending delete escalation.

research-loop has no routes. Detail, approvals, settings, and the engine drawer are React state. Reviews used `--click` and `--wait-for` so each screen was the one scored.

Viewports: desktop `1440×900`, compact `1024×700`, mobile `390×844`. Each screen also ran `--color-scheme both` at desktop and `--reflow` at 200% zoom. `--interactive` covered keyboard focus, form labels, and drawer Escape / focus containment.

Default theme is dark (`localStorage` `research-loop-theme`). `--color-scheme both` emulates `prefers-color-scheme` and does not flip this app. Light theme was audited separately by clicking **Light theme**.

## Extract times

Deterministic extract stayed well under 100 ms. Representative desktop interactive passes:

| Screen | Viewport | Extract | Archetype |
| --- | --- | ---: | --- |
| First-run | 1440×900 | 23 ms | app_dashboard |
| First-run | 390×844 | 21 ms | app_dashboard |
| Home, populated | 1440×900 | 51 ms | app_dashboard |
| Home, populated | 1024×700 | 47 ms | app_dashboard |
| Home, populated | 390×844 | 31 ms | app_dashboard |
| Project detail, running | 1440×900 | 44 ms | app_dashboard |
| Project detail, paused | 1440×900 | 44 ms | app_dashboard |
| Project detail, errored | 1440×900 | 44 ms | app_dashboard |
| Searches & Sources | 1440×900 | 46 ms | app_dashboard |
| Approvals | 1440×900 | 30 ms | app_dashboard |
| Settings drawer | 1440×900 | 64 ms | app_dashboard |
| Engine drawer | 1440×900 | 59 ms | app_dashboard |
| Engine logs | 1440×900 | 59 ms | app_dashboard |
| Home reflow | 1280×720 @ 200% | 27 ms | app_dashboard |
| Detail reflow | 1280×720 @ 200% | 44 ms | app_dashboard |

## Real issues eyeline caught

These held up against the screenshots and the research-loop source. Disabled-button contrast, modal backdrop occlusion of the page behind a drawer, and clipped layout boxes that do not paint were treated as eyeline false positives and are not listed here.

### 1. Drawers do not contain focus

- Severity: critical
- Principle: `a11y.modal-focus`
- Where: `desktop/src/components/spectrum/Dialog.tsx`, `[role="dialog"]`
- Screens: Settings, Engine, Engine logs, and any `--interactive` pass that opens Settings
- Evidence: after the drawer opens, focus stays on the trigger. Tab leaves the dialog. Escape does close it.
- Fix options:
  - Move focus to the first field or **Done** on open, wrap Tab at the ends, and restore focus to the trigger on close. Tradeoff: a strict trap is wrong if this drawer later becomes a non-modal inspector.
  - Use a native `<dialog>` with `showModal()`. Tradeoff: less control over the existing Spectrum drawer animation and underlay click.

### 2. Narrow layouts hide the project list and cover it

- Severity: major
- Principle: `layout.occlusion`
- Where: `desktop/src/styles.css` `@media (max-width: 960px)` `.sidebar { max-height: 42vh; }` and `.sidebar-projects { overflow: auto; }`
- Screens: home, detail, and sources at `390×844` and at 200% reflow
- Evidence: on mobile the project list viewport collapses to about 8 px. Hit-testing the four `.sidebar-project` buttons lands on **Overview**, **Settings & API Keys**, **Light theme**, or **Engine**. The same collapse paints those rows under the canvas at reflow, and **Approvals** / **Settings** can land under the canvas title.
- Fix options:
  - Drop the 42vh cap, or give `.sidebar-projects` a minimum height and let the page scroll. Tradeoff: the project list takes more of the first screen.
  - Collapse the sidebar into a project menu on small windows. Tradeoff: one extra tap to switch projects.

### 3. Row actions scroll out of the project table

- Severity: major
- Principle: `layout.clipped-control`
- Where: `desktop/src/styles.css` `table.projects { min-width: 860px; }` inside `.s2-table-view { overflow: auto; }`
- Screens: home at `1024×700` and `390×844`
- Evidence: **Stop**, **Continue**, and **Start** sit past the visible edge of the table scroller. On compact desktop the Blockers and Quick Action columns are off-screen until the table is scrolled sideways.
- Fix options:
  - Remove the 860 px minimum and hide Cycle / Time / Tokens before the action column. Tradeoff: less telemetry in the list; detail still has the full bar.
  - Pin the Quick Action column. Tradeoff: the pinned column consumes width the topic column wants.

### 4. Project rows open only with a pointer

- Severity: major
- Principle: `a11y.keyboard-access`
- Where: `desktop/src/views/HomeView.tsx` `tr` with `onClick`, `table.projects tbody tr { cursor: pointer; }`
- Screens: populated home at every viewport
- Evidence: each project row is pointer-clickable and is not in the tab order. Sidebar project buttons are a keyboard path on desktop. On mobile those sidebar buttons are covered, so the table row is the remaining open path and it is mouse-only.
- Fix options:
  - Put a real button or link on the project name. Tradeoff: the whole row is no longer the hit target unless the button stretches.
  - Give the row `tabindex="0"` and Enter/Space activation, with the project name as the accessible name. Tradeoff: four extra tab stops.

### 5. Mobile controls are short and packed

- Severity: major for target size, minor for spacing
- Principles: `a11y.target-size`, `layout.mobile-spacing`
- Where: `desktop/src/styles.css` `.s2-button` `min-height: 28px`, `.first-run-provider` `min-height: 28px`, `.sidebar-nav-item`, `#first-run-key`, `#key-gemini`, `#key-openai_compat`, `#key-context_dev`
- Screens: first-run, home, approvals, and settings at `390×844`
- Evidence: primary mobile controls measure 28–36 px tall against a 44 px floor. Footer items **Overview**, **Approvals**, **Settings & API Keys**, and **Light theme** are 2 px apart. Detail **Start** / **Stop** / **Continue** are about 2 px apart. Settings **Show** is 52×28. Key fields are 36 px tall. Engine drawer **Restart engine** is 100×28, **Engine logs** is 84×28, and **Done** is 51×28.
- Fix options:
  - Raise mobile min-height to 44 px and add 8 px gaps in the stacked sidebar. Tradeoff: the first-run form and settings drawer get longer.
  - Keep 32 px controls for the Tauri desktop window and apply the 44 px floor only under 960 px. Tradeoff: two density modes to maintain.

### 6. Detail tabs clip on a narrow canvas

- Severity: major
- Principle: `layout.clipped-control`
- Where: `desktop/src/components/spectrum/Tabs.tsx`, `.s2-tabs` / `.canvas-tabs`
- Screens: project detail and Searches & Sources at `390×844`; **Blockers** also clips at reflow
- Evidence: **Analogies**, **Dead Ends**, **Discoveries**, and **Blockers** are cut off by the tab scroller. Source title links such as the ACORN result are clipped in the sources table.
- Fix options:
  - Let the tab list wrap onto a second row. Tradeoff: the report starts lower.
  - Keep one scrolling tab row and add a visible overflow cue. Tradeoff: later tabs stay hidden until the user discovers the scroll.

### 7. Boot swap shifts the shell

- Severity: major
- Principle: `layout.cls`
- Where: `desktop/src/App.tsx` boot status `Starting local engine…`, then the canvas; largest shift attributed to `#root`
- Screens: compact and mobile passes, and reflow. Measured CLS 0.122 at `1024×700`, 0.166 at `390×844`, 0.104 at reflow. Desktop `1440×900` home did not cross the 0.1 flag.
- Evidence: the first paint includes the boot status, then the project canvas replaces it.
- Fix options:
  - Reserve the canvas height and keep the sidebar mounted during boot. Tradeoff: a short empty canvas before data arrives.
  - Skip the boot message when the health probe returns immediately. Tradeoff: a slow daemon then appears with no status.

### 8. Reflow pushes actions out of view

- Severity: major, and critical where eyeline treats a **Continue** button as the primary CTA
- Principles: `layout.reflow-clip`, `layout.reflow-cta`, `layout.occlusion`
- Screens: home, detail, settings, and engine at 200% zoom
- Evidence: the stacked sidebar consumes the short reflow viewport. Home **Continue** leaves the viewport. Detail **Blockers** clips. Settings and engine reflow also flag a clipped button and a **Continue** control that is no longer in view.
- Fix options:
  - Same sidebar fix as issue 2, plus wrapping the detail header actions. Tradeoff: Start / Stop / Continue stack and use vertical space.
  - Keep the desktop sidebar at reflow widths above 960 CSS px. Tradeoff: 200% zoom on a short window still needs the stacked layout.

### 9. Small labels

- Severity: minor
- Principle: `type.min-size`
- Where: `.sidebar-mark` at 10 px; `.sidebar-section-label`, `.first-run-kicker`, and `table.projects th` at 11 px
- Screens: every desktop and mobile pass
- Evidence: those labels are under the 12 px floor.
- Fix options:
  - Raise them to 12 px. Tradeoff: the uppercase table header and sidebar section label get slightly louder.
  - Leave 11 px for non-essential chrome and keep body and control text at 12 px or above. Tradeoff: the floor stays missed on those labels.

## Screen by screen

### First-run API key setup

Empty mock, `.first-run`. Desktop and compact interactive passes: minor type-size findings, plus `a11y.modal-focus` because interactive opens Settings. Mobile adds short targets on **+ New Research**, sidebar rows, Gemini / OpenAI, the key field, and **Test & Save**, and 2 px gaps in the footer. `--color-scheme both` and reflow had no major findings. The key field is labeled `#first-run-key`. Escape closes Settings. Focus does not enter it.

### Home project list

Populated mock, `table.projects`. Desktop: four pointer-only rows, plus the Settings focus miss from `--interactive`. Compact adds CLS 0.122 and clipped **Stop** / **Continue** / **Start**. Mobile adds covered sidebar projects, clipped **Stop** / **Continue**, short targets including **Approve** 67×28 and **Deny** 50×28, and CLS 0.166. `--color-scheme both` on the default dark theme had no major findings. Light theme, opened with the sidebar toggle, kept the same row, clip, cover, and focus findings and did not introduce contrast failures. On light mobile the covered project row lands on **Dark theme**. Light theme plus `--color-scheme both` then flagged `scheme.no-dark-adapt`, because the app stays light when `prefers-color-scheme` is dark.

### Project detail: Start, Stop, Continue

Opened with `.sidebar-project`. Running detail shows **Stop** enabled and **Start** / **Continue** disabled. Paused detail is the Continue state. Errored detail shows the blocker and **Start**. At `1440×900` the static detail screen had no major findings beyond type size. `--interactive` then opened Settings and reported the focus miss. Compact detail added CLS 0.122. Mobile detail, reached by activating the covered sidebar button in the DOM, showed clipped tabs, covered project rows, short targets, and CLS 0.166. Reflow clipped **Blockers** and covered the collapsed project list.

Disabled **Start** / **Continue** / **Stop** measured 2.7:1. That is below 4.5:1, and WCAG does not require contrast on inactive controls, so eyeline no longer scores it. Raising disabled contrast is still a reasonable polish if the disabled actions should stay readable.

### Searches & Sources

Running project, **Searches & Sources** tab. Desktop matched detail: type size, then the Settings focus miss. Mobile clipped tab labels and source links, and the sources table still scrolls sideways.

### Approvals

**Approvals** with one pending delete escalation for CAPS mechanism check. Desktop pass was clean apart from type size and the Settings focus miss from `--interactive`. Mobile repeated the short sidebar targets, 2 px gaps, and CLS. The Approve / Deny pair is 6 px apart. Reflow covered the collapsed project list under the Approvals canvas.

### Settings drawer

Opened with **Settings & API Keys**. Fields `#key-gemini`, `#key-openai_compat`, and `#key-context_dev` are labeled. Desktop interactive pass: only `a11y.modal-focus`. Compact adds CLS 0.122. Mobile adds short **Show** / **Save** targets, 36 px fields, and CLS 0.166. `--color-scheme both` on the open drawer had no findings. The drawer scrolls; **Done** sits below the first screen of the drawer.

### Engine status and logs

Opened with the **Engine** pill, then **Engine logs**. Desktop: focus is not contained. Browser mode has no Tauri log bridge, so the log pane correctly shows `No engine logs yet.` That empty state is a browser limitation, not a missing drawer. Compact adds CLS 0.122 and the same focus miss. Mobile adds short **Restart engine**, **Engine logs**, and **Done** targets, plus CLS 0.166. Controls behind the open drawer are not scored. Reflow clips a button and moves **Continue** out of view.

## What changed in eyeline

Dogfood found React-SPA and false-positive gaps. Each has an offline fixture.

- `--click` and `--wait-for` reach screens that are not URLs. Clicks re-run after a `--color-scheme both` reload. A covered control falls back to a DOM click so the destination can still be audited. If a persisted toggle makes the original click target disappear and the destination is already visible, the click is skipped.
- A sidebar plus main canvas is classified as `app_dashboard`, including shells that use `.canvas` instead of `<main>`. An open settings drawer is no longer treated as `form_flow`.
- The repo constitution's default **Continue** CTA is not enforced on an app dashboard unless `--workflow` is passed. A repeated row label is not treated as the page CTA.
- Modal trigger matching uses word boundaries, so **Research Loop** no longer counts as a Search trigger. **Settings** and **Engine** do open the drawer audit. An already open dialog is audited in place.
- Pointer-only `cursor: pointer` rows are flagged as `a11y.keyboard-access`.
- Actions clipped by a horizontal scroller are flagged as `layout.clipped-control`.
- Controls whose hit point belongs to another control are flagged as `layout.occlusion`, including the collapsed mobile project list.
- Disabled and `aria-disabled` controls are excluded from contrast failures.
- Controls behind an open `aria-modal` dialog are excluded from occlusion, overlap, spacing, clipped-action, and pointer-row findings. A drawer that covers the viewport is not failed for a missing visible backdrop.
- Reflow overlap uses the visible clipped box, so a collapsed nav item's layout box is not treated as overlapping **Start**.

## Prioritized polish order for research-loop

1. Contain focus in `Dialog.tsx` and restore it on close.
2. Stop the sub-960 px sidebar from collapsing the project list under the footer and canvas.
3. Keep **Stop** / **Continue** / **Start** visible at 1024 px and on mobile.
4. Make project rows keyboard-activatable, especially while the sidebar list is covered.
5. Raise mobile targets to 44 px and separate the footer actions.
6. Wrap or otherwise expose the detail tabs and source links.
7. Reserve space through the boot swap to bring CLS under 0.1.
8. Decide whether 10–11 px chrome labels should move to 12 px.

## Artifacts

Screenshots from the dogfood run were captured locally during the audit.
