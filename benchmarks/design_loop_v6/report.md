# eyeline v6 closed-loop design benchmark

Ahmad's test: design real screens, review them with `eyeline`, fix what the review and the screenshots show, then compare. Four fresh HTML/CSS/JS UIs were written as a coding agent would ship a first pass. They were not seeded with cartoon bugs.

Each screen was reviewed with:

```bash
eyeline context <ui> --viewport 1440x900
eyeline context <ui> --viewport 390x844
eyeline review <ui> --interactive --color-scheme both --reduced-motion --viewport 1440x900 --deterministic-only
eyeline review <ui> --interactive --color-scheme both --reduced-motion --viewport 390x844 --deterministic-only
eyeline review <ui> --interactive --color-scheme both --reflow --reduced-motion --deterministic-only
```

UI 3 auto-detected as RTL from `dir="rtl"` and Arabic copy. Finding counts below are from the upgraded v6 engine, after the blind-spot and false-positive fixes in this loop.

## Before / after

| UI | Desktop before → after | Mobile before → after | Reflow before → after | `eyeline compare` desktop | `eyeline compare` mobile |
|---|---:|---:|---:|---|---|
| 1. SaaS billing & team settings | 13 → 1 | 11 → 1 | 6 → 1 | **after** (39 → 1) | **after** (33 → 1) |
| 2. Checkout & sticky order summary | 8 → 0 | 16 → 0 | 6 → 0 | **after** (24 → 0) | **after** (46 → 0) |
| 3. Arabic/Urdu RTL Quran study | 5 → 0 | 7 → 0 | 5 → 0 | **after** (13 → 0) | **after** (19 → 0) |
| 4. AI workspace, inspector, command modal | 9 → 1 | 13 → 1 | 10 → 1 | **after** (21 → 1) | **after** (33 → 1) |

`eyeline compare` picked **after** on 4/4 UIs at both desktop and mobile. Remaining after findings are minor `attention.noisy-chrome` notes on the billing sidebar and the workspace header. Checkout and the RTL study screen are clean on desktop, mobile, and 200% reflow.

## What eyeline caught on the first drafts

### UI 1 — Northwind billing

- Muted trial copy, plan blurbs, and table headers failed WCAG AA (`#8b919c` on white, 2.95–3.17:1).
- Four filled actions competed: Invite teammate, Manage Pro, and two Upgrade plan buttons. The configured primary CTA ranked 4th.
- `--color-scheme both` showed the page stayed light. The Dark toggle only flipped `body` and left cards white.
- Mobile kept a 232px sidebar, leaked 248px of horizontal overflow, and clipped Invite / Upgrade off the right edge. Nav links and buttons were 34px tall.

### UI 2 — Harbor Goods checkout

- Two Place order buttons shared the high-attention tier.
- Promo code had only a placeholder.
- Empty required submit produced native invalid fields with no `aria-invalid` and no alert.
- Muted “Checkout” and shipping price were 3.77:1.
- Mobile inputs were 42px tall. The sticky bar covered the form Place order button.
- Dark scheme did not adapt.

### UI 3 — Quran study card

- Auto RTL ran without `--rtl`.
- `#ayah-text` kept `text-align: left` on Arabic verse copy.
- The play control used physical `padding-left: 16px`.
- The progress wave kept an infinite pulse under `prefers-reduced-motion: reduce`.
- Mobile Previous / Next buttons were 42px tall.
- Dark scheme did not adapt.

### UI 4 — Lumen workspace

- Status pills were 11px.
- Mobile leaked 22px of horizontal overflow. The Command button was 42px tall.

The first v5 review of UI 4 desktop returned exit 0. The command palette, missing inspector, and unlabeled search field were still invisible to the engine. That is the honesty gap this loop closed.

## Blind spots found in the screenshots, then fixed in eyeline

These were visible in the rendered first drafts and missing from the first review:

1. **Command palette without dialog semantics.** UI 4 opened a large fixed overlay with no `role="dialog"`, no backdrop, no Escape close, and focus left on the trigger. The modal audit only looked for `[role=dialog]`, `[aria-modal=true]`, or `dialog[open]`, so a visually open palette produced no findings. v6 now treats a newly opened fixed overlay from a command/dialog trigger as an overlay, flags `a11y.modal-semantics`, and still runs backdrop, Escape, focus containment, and unlabeled-field checks.
2. **Hidden mobile inspector and nav.** UI 4 set `aside` and `.inspector` to `display: none` under 900px and offered no Menu or Inspector control. v6 flags `layout.hidden-panel` on viewports ≤480px when a sidebar or inspector disappears and nothing visible reopens it.
3. **Mixed Arabic + URL without isolation.** On the mobile study card the Latin URL dropped onto its own line. `rtl.bidi-clip` only fires when the string is actually truncated. v6 adds `rtl.bidi-mix` when an RTL paragraph mixes Arabic/Urdu with a URL or Latin phrase and does not wrap the Latin run in `<bdi>` or `dir="auto"`.
4. **`eyeline context` ignored mobile.** The context command had no `--viewport`, so the mobile context pass still extracted 1440×900. Context now accepts `--viewport`, and `eyeline compare` accepts the same review flags used in this loop.

Offline regressions: `tests/fixtures/modal-nonsemantic`, `tests/fixtures/hidden-panel`, `tests/fixtures/bidi-mix`.

## False positives tuned out

The first RTL pass flagged three icon issues on UI 3 that the screenshot did not support:

- The play glyph `▶` is a media control. Mirroring it would reverse playback meaning. v6 skips play/pause/recitation controls unless they also carry an arrow/chevron class.
- Previous used `→` and Next used `←`. In RTL those glyphs already point toward the start and end edges. v6 treats that orientation as mirrored and still flags an LTR next arrow such as `التالي →`.

Regression: `tests/fixtures/rtl-media-good` must stay free of `rtl.unmirrored-icon`. `tests/fixtures/rtl-good` now isolates its URL with `<bdi dir="ltr">` so the clean RTL page stays clean under `rtl.bidi-mix`.

## Fixes applied from resolution options

- **Billing:** darker muted text, one Upgrade plan CTA, quiet secondary actions, `prefers-color-scheme` tokens, 44px targets, and a stacked mobile nav so the 390px viewport no longer overflows.
- **Checkout:** promo label, one desktop Place order, `aria-invalid` plus `role="alert"` on empty submit, 44px fields, dark tokens, shipping-first mobile layout, and a sticky bar that becomes in-flow on short reflow viewports so it does not cover fields.
- **Study card:** `text-align: start`, equal inline padding on play, `<bdi>` around verse numbers and the URL, Urdu gloss, reduced-motion stop, dark reading theme, and a larger labeled play CTA.
- **Workspace:** `role="dialog"` `aria-modal="true"`, backdrop, Escape, focus return, labeled search, 12px pills, and mobile Menu / Inspector buttons with `aria-controls`.

## Visual proof

Before and after screenshots for each UI were captured locally during the design loop.
