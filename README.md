# eyeline

**Sightline & UX Sense Engine for coding agents.** `eyeline` measures a rendered UI, surfaces the context an agent needs to reason about it, and returns tradeoff-aware resolution options — not a pile of bare complaints.

Deterministic checks catch objective signals and surface UX context. Final design judgment stays collaborative between the coding agent and the team's `eyeline.config.yaml` (legacy `ux.config.yaml` still loads).

## 60-second quickstart

```bash
npm install
npx playwright install chromium
npm run build
npx eyeline review https://docs.stripe.com --deterministic-only
npx eyeline review https://docs.stripe.com --color-scheme both --deterministic-only
npx eyeline review https://www.amazon.com --reflow --deterministic-only
npx eyeline review https://ar.wikipedia.org/wiki/تجويد --deterministic-only
npx eyeline review https://linear.app --reduced-motion --deterministic-only
```

Local files and localhost work the same way:

```bash
npx eyeline init --preset linear-minimal --primary-cta "New issue"
npx eyeline context ./index.html --json
npx eyeline review http://127.0.0.1:3000 --interactive --deterministic-only
npx eyeline compare before.html after.html --deterministic-only
npx eyeline graph https://docs.stripe.com --json
npx eyeline graph diff before-graph.json after-graph.json
npx eyeline mcp
```

Default viewports are desktop `1440×900` and mobile `390×844`. `--reflow` loads `1280×720`, applies 200% zoom, and falls back to a `640×360` CSS viewport when zoom does not shrink the layout. Exit code `1` means critical or major findings. Exit code `2` means the run itself failed.

## Why this exists

On teams without a dedicated designer, every engineer (and every coding agent) ships UI. "UX subjectivity" becomes largely objective once it is anchored to:

- target persona and user state
- the primary workflow / CTA
- a git-versioned design constitution (`eyeline.config.yaml`)

`eyeline` is built for that loop: fast, low-token, DOM-grounded, and agent-oriented.

## Architecture

1. **Layer 1 — deterministic DOM & visual pre-pass (0 tokens).** Headless Playwright extracts geometry, computed styles, alpha-composited contrast, clipping, overflow, hit targets, occlusion, header load, whitespace/density, and UI hue counts. Text over gradients, images, video, or canvas emits `a11y.contrast.needs-visual-check` instead of a false deterministic contrast failure.
2. **Layer 2 — object-level attention hierarchy (0 tokens).** Visual weight = area × contrast × chroma × elevation × type × centrality, following object-level attention (OAT / UEyes) and Adobe Spectrum 2: *only one element or group should have high attention on a page*.
3. **Layer 3 — Set-of-Mark annotation.** Real `getBoundingClientRect()` boxes become `[#id]` marks. Outputs `som.png` and a severity-coded `annotated.png` with a legend.
4. **Layer 4 — `eyeline.config.yaml`.** Preset, personas, workflows, budgets, principles, optional golden examples. `ux.config.yaml` is accepted as a fallback.
5. **Layer 5 — optional calibrated VLM + MCP + GitHub Action.** Two-step self-grounded verification. Findings that cannot cite an existing `[#id]` and a `principle_id` are dropped. No 1–10 Likert scores.
6. **v12 uncanny-feel, brand-physics, and locked product decisions (`src/judgment/`).** Zero LLM calls. v11 invariants stay in place, and v12 adds false-bottom / prison-bar / spacing / affordance / hover-jitter / orphan / nested-scroll checks, LMS colorblind channel separation, chromatic pop-out, dark-mode elevation monotonicity, halation, and an optional `eyeline.config.json` Product/Brand Vector. Outputs split into `objective_findings` (the deterministic 95%) and `product_decisions` (the stakeholder 5%).

Layers 1–3 and the v11 judgment layer run standalone when no VLM key is set or `--deterministic-only` is passed.

Live pages are loaded with `domcontentloaded` plus a bounded settle (fonts, images, short paint wait). Interstitial and block screens are retried, then fail the run instead of scoring an empty shell. `eyeline` infers a page archetype (`landing`, `app_dashboard`, `dense_reference`, `article_docs`, `form_flow`) so dense reference UIs such as Hacker News, MDN, or Stripe docs are not scored with naive "too many links" budgets. Mobile viewports use a 44×44 floor for primary buttons/inputs and a 24×24 floor for compact header, footer, and text links. Decorative product mocks, badges, and inline paragraph links are excluded from those target checks.

Pass `--interactive` or run `eyeline flow` to audit keyboard focus, pointer-only rows, form labels/errors, and modal/drawer behavior after the static review. SPA screens that are not URL-addressable can be reached with repeated `--click <selector>` and `--wait-for <selector>`; those steps re-run after a `--color-scheme both` reload.

### Durable navigation graph (v8)

`eyeline graph <target>` crawls same-origin links, nav buttons, tabs, and in-app drawers into `eyeline-graph.json`. Later runs merge into that file so the map grows instead of treating each screen as an isolated audit.

Each node stores the screen id, URL or trigger, depth from the entry, title/H1, landmarks, primary actions, and a visual hierarchy signature (H1 size/weight, primary CTA prominence, nav chrome weight). Each edge stores the source screen, trigger label/selector/role, target screen, transition latency, whether focus was preserved, and whether a return path exists.

Every crawled screen is then scored against the screens that navigate to it and from it:

- **Inbound scent.** The destination H1, dialog title, selected tab, or active nav must match the trigger label.
- **Depth and orientation.** At depth `>= 2`, a breadcrumb, back control, or highlighted parent nav is required.
- **Hierarchy vs depth.** Sibling screens are flagged for jarring heading or chrome jumps. Detail screens are flagged when the header is weaker than secondary nav chrome.
- **`eyeline graph diff before.json after.json`.** Catches broken transitions, lost return paths, and newly introduced dead ends.

### Dark / light scheme parity

`--color-scheme dark|light|both` sets Playwright `colorScheme` / `prefers-color-scheme`. Dark passes flag:

- pages that stay on a light canvas (`scheme.no-dark-adapt`)
- hardcoded light cards or inputs with unreadable text (`scheme.light-surface`)
- dark logos or icons that disappear on dark surfaces (`scheme.dark-logo`)
- contrast failures that appear only in dark mode (`scheme.contrast-regression`)

`--color-scheme both` reviews light, reloads in dark, then diffs the two passes.

### 200% zoom / WCAG 1.4.10 reflow

`--reflow` checks horizontal overflow, overlapping nav/header items, clipped buttons/dialogs, and CTAs that leave the viewport.

### RTL / BiDi layout

Pages with `dir="rtl"` or dominant Arabic, Hebrew, or Urdu text are audited automatically. `--rtl` forces RTL simulation on an LTR page. The audit flags hardcoded `text-align: left`, visible overflow past the left edge, physical `padding-left` / `margin-left` on fields, unmirrored directional icons, mixed Latin/URL truncation, and mixed Arabic/Urdu copy whose Latin URL or phrase is not isolated. Play/pause glyphs and already RTL-oriented next/previous arrows are left alone. Resolution options prefer `text-align: start`, `margin-inline-start`, `padding-inline-start`, `dir="auto"`, and `<bdi>`.

### Reduced motion & visual stability

`--reduced-motion` sets Playwright `reducedMotion: 'reduce'` and flags infinite or >500 ms CSS animations plus autoplaying video that ignore the preference. Every review also measures Cumulative Layout Shift during initial settle and flags CLS ≥ 0.1 with the shifting element selector.

## Closed-loop agent workflow

```
ux_context  →  ux_review  →  apply a judgment-driven fix  →  ux_compare
```

1. **`ux_context`** — layout regions, page archetype, primary vs secondary surfaces, attention distribution, matched persona/state, and what the user is trying to accomplish.
2. **`ux_review`** — `context_brief`, `objective_findings`, and `product_decisions`. Every finding includes `user_impact` and 1–3 `resolution_options` with selector, mark id, suggested change, and an explicit tradeoff. Product decisions carry the measured metric, concrete options, and trade-offs for a lead.
3. **Agent judgment** — pick an option that fits the constitution; do not auto-patch blindly.
4. **`ux_compare`** — before/after evidence that the chosen fix actually helped.

This loop is covered by `tests/e2e/fixtures.test.ts`. Real-web calibration lives in `benchmarks/real_web_v5/report.md`. The v6 design loop — four fresh UIs, review, fix, compare — lives in `benchmarks/design_loop_v6/report.md`.

## Capabilities

- **v1–v2.** Deterministic DOM measurement, attention hierarchy, Set-of-Mark annotation, and `eyeline.config.yaml`.
- **v3.** Mobile target precision, keyboard/form/modal flow audits, and extract-speed bounds.
- **v4.** Light/dark scheme parity and 200% reflow.
- **v5.** RTL/BiDi, reduced motion, and CLS.
- **v6.** Closed-loop `ux_context` → `ux_review` → fix → `ux_compare`.
- **v7.** SPA `--click` / `--wait-for`, pointer-only rows, clipped actions, and covered controls.
- **v8.** Durable navigation graph, inbound scent, return-path orientation, and `eyeline graph diff`.
- **v9.** General-purpose hardening: shadow DOM piercing, wrapped-link and disabled-control occlusion immunity, sticky-focus coverage, CJK clipping, late hydration CLS, `.html` URL loading, and Goodhart-resistant compare.
- **v10.** 95/5 mathematical judgment: salience entropy, lattice residual, type monotonicity, interaction friction, graph topology, and an explicit product-decision queue. Calibration: `benchmarks/judgment_v10/report.md`.
- **v11.** High-dimensional coupled judgment: Gestalt separation, spatial balance, OKLCH harmony, micro-typography, clutter, interaction safety, AI-slop vs brand craft, visual grabbing / eye-ergonomics, and second-order failure modes. Calibration: `benchmarks/judgment_v11/report.md`.
- **v12.** Uncanny-feel perceptual polish, brand-design physics, and a locked/unlocked Product/Brand Vector in optional `eyeline.config.json`. Calibration: `benchmarks/judgment_v12/report.md`.

## MCP (Cursor / Claude Code)

Cursor (`.cursor/mcp.json`) and Claude Code (`.mcp.json`) can both launch the stdio server:

```json
{
  "mcpServers": {
    "eyeline": {
      "command": "npx",
      "args": ["eyeline", "mcp"]
    }
  }
}
```

From a local checkout, point `command` at `node` and `args` at `["dist/cli.js", "mcp"]`.

Tools:

| Tool | Purpose |
|---|---|
| `ux_context` | Structured UX context for reasoning |
| `ux_review` | Context + `objective_findings` + `product_decisions` + annotated PNG path. Optional `interactive`, `color_scheme`, `reflow`, `rtl`, and `reduced_motion` |
| `ux_flow` | Keyboard, form, and modal/drawer audits on top of the static review |
| `ux_compare` | Before/after pairwise check after a fix, including the 95/5 split on both sides |
| `ux_nav_graph` | Crawl or diff a durable navigation graph, with topology, objective findings, and product decisions |
| `ux_init_config` | Scaffold `eyeline.config.yaml` |

## GitHub Action

```yaml
name: eyeline
on:
  pull_request:
jobs:
  review:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 22
      - run: npm ci && npx playwright install --with-deps chromium && npm run build
      - run: node dist/cli.js review "$TARGET" --deterministic-only --color-scheme both --json
        env:
          TARGET: ${{ vars.EYELINE_TARGET || 'tests/fixtures/good/index.html' }}
```

See `action.yml` and `.github/workflows/eyeline.yml`. The workflow writes a findings table and uploads the annotated screenshot.

## Design-loop benchmark (v6)

Four freshly designed screens were reviewed, fixed from `eyeline` findings, and compared. `eyeline compare` picked **after** on 4/4 UIs. Full matrix: `benchmarks/design_loop_v6/report.md`.

| UI | Desktop before → after | Mobile before → after | Compare |
|---|---:|---:|---|
| SaaS billing | 13 → 1 | 11 → 1 | after |
| Checkout | 8 → 0 | 16 → 0 | after |
| RTL Quran study | 5 → 0 | 7 → 0 | after |
| AI workspace | 9 → 1 | 13 → 1 | after |

## Real-web benchmark (v5)

Live Playwright runs of `eyeline` 5.0.0, deterministic layers only. Full matrix: `benchmarks/real_web_v5/report.md`.

| URL | Desktop | Mobile | Reduced motion | Extract ms |
|---|---:|---:|---:|---|
| https://ar.wikipedia.org/wiki/تجويد | 10 | 0 | — | 132–196 |
| https://www.aljazeera.net | 10 | 15 | — | 177–333 |
| https://www.bbc.com/arabic | 0 | 0 | — | 64–65 |
| https://linear.app | — | — | 0 | 111 |
| https://stripe.com | — | — | 2 | 57 |

Arabic Wikipedia, Al Jazeera, and BBC Arabic auto-detected as RTL and produced no RTL layout findings after carousel clipping and chevron-gap class tokens were excluded. Linear and Stripe honored `prefers-reduced-motion: reduce`. Wikipedia desktop extract was 196 ms.

## Optional VLM

Set one of:

- `OPENAI_API_KEY` (+ optional `OPENAI_BASE_URL`, `EYELINE_VLM_MODEL`)
- `GEMINI_API_KEY`
- `EYELINE_VLM_PROVIDER=openai|gemini`

`UX_CRITIC_*` environment variables remain accepted as a fallback. Without a key, the engine stays at 0 tokens.

## Safety

- Local HTML files and localhost are allowed for dev loops.
- Remote hosts are resolved and private / metadata addresses are blocked.
- Non-HTML files are rejected.

## Honesty about accuracy

Deterministic layers are precise about geometry, contrast math, overflow, hue counts, occlusion hit-testing, attention-weight collisions, and the v12 mathematical invariants. They do not replace the remaining 5% of product judgment: two high-salience CTAs, power-user density vs calm whitespace, progressive disclosure vs upfront controls, intentional high-chroma brand palettes, and mobile thumb-zone placement are isolated as `product_decisions`. Gradient and photo backgrounds are flagged for a visual check rather than scored as if the CSS background color were the painted pixels. Every finding carries persona impact and tradeoffs, and `eyeline.config.yaml` is the team's source of truth.

## License

MIT. See `LICENSE`.
