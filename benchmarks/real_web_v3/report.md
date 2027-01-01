# eyeline real-web calibration (v3)

Live Playwright runs of `eyeline` 3.0.0 against public pages. Deterministic layers only. Mobile calibration uses `390×844`. Finding counts are after the engine's per-principle cap (8 examples plus one grouped overflow row).

v2 baseline is `benchmarks/real_web_v2/report.md`. v3 keeps the same live-web hardening and adds mobile precision, extract speed, and opt-in interactive flow audits.

## Mobile precision (v2 → v3)

v2 scored every non-inline control against the 44px mobile floor and also scored 8px type inside Linear's product mock. v3 separates:

- **Primary controls** (`button`, `input`, `select`, `textarea`, and button-like links with a fill or border): 44px floor
- **Compact chrome** (header/nav/logo text links, 32px-tall nav items): 24px floor
- **Skipped as intentional compact patterns**: inline paragraph links, footer text-link lists, decorative badges/avatars, and product-mock / illustration clusters

| URL | v2 mobile findings | v3 mobile findings | Extract ms v2 → v3 | What changed |
|---|---:|---:|---|---|
| https://linear.app | 27 | 4 | 553 → 64 | Dropped mock 8px type, 16–22px mock buttons, mock spacing, 32px logo, and 32px Log in. Remaining: Sign up 73×32, Get started 95×32, Contact sales 109×32, New Workbench 134×20. |
| https://stripe.com | 5 | 1 | 231 → 105 | Compact logo/menu/customer-logo links no longer fail the 44px floor. Remaining: 40×40 primary control. |
| https://vercel.com | 4 | 3 | 548 → 80 | Logo compact target dropped. Remaining 32–40px primary CTAs. |
| https://www.bbc.com | 3 | 2 | 405 → 41 | Compact header text dropped. Remaining 50×30 menu/search and 32×20 account button. |
| https://www.theguardian.com/international | 11 | 10 | 1432 → 124 | Donation overlay occlusion stays. One compact 36×52 header target dropped. |
| https://www.ebay.com | 15 | 10 | 6093 → 97 | App-banner / photo-caption issues stay. Compact category text links dropped. Search field 358×40 and 32px icon buttons remain. |
| https://news.ycombinator.com | 27 | 27 | 261 → 86 | Real dense-reference issues kept: 3.54:1 gray meta, 10.7px type, 18×10 upvote targets. |

Linear mobile is now a clean signal: four genuine hit-target misses, no mock-UI spam. Hacker News stays noisy because those measurements are real.

## Shadow DOM and large-DOM extract speed

v2 GitHub extract was 5,331 ms with 22 shadow roots. Profiling showed `getComputedStyle` / `getBoundingClientRect` on ~2,400 nodes costs ~7 ms. The 5 s cost was `visuallyHidden()` calling `textContent` on every ancestor of every node, including `html`/`body`, which concatenates the whole document thousands of times.

v3 changes:

- Cache computed style, bounding rect, and hidden-state per element
- Read skip-link `textContent` only when height ≤ 4px
- Prune `display:none` subtrees and skip hidden/collapsed shadow hosts
- Batch the interesting-node walk on cached style/rect
- Hit-test (`elementsFromPoint`) only interactive controls and headings

| URL | Viewport | Shadow roots | v2 extract ms | v3 extract ms |
|---|---|---:|---:|---:|
| https://github.com/ahmadshah2103/research-loop | desktop | 20 | 5331 | 191 |
| https://github.com/ahmadshah2103/research-loop | mobile | 11 | 2279 | 89 |
| https://www.ebay.com | mobile | 0 | 6093 | 97 |
| https://www.ebay.com | desktop | 0 | 2792 | 92 |
| https://www.theguardian.com/international | mobile | 0 | 1432 | 124 |
| https://linear.app | mobile | 0 | 553 | 64 |

GitHub desktop extract is **191 ms**, under the 1.5 s target. Repeat extracts on the same loaded page measured 172–178 ms.

eBay desktop loaded the real homepage this pass (v2 had survived an interstitial and scored a thinner page), so finding counts are not a like-for-like precision comparison. Extract time still fell from 2,792 ms to 92 ms.

## Interactive state and flow audits

Opt-in via `eyeline review --interactive`, `eyeline flow`, MCP `ux_review` with `interactive: true`, or MCP `ux_flow`.

Checks:

- Tab through the first ~15 focusable elements; require a visible `:focus-visible` outline, box-shadow, or border change; detect focus traps
- When a form is present: missing `<label>` / `aria-label` / `aria-labelledby`, silent invalid submit, disabled/loading button clarity
- When a menu/search/dialog trigger exists: backdrop occlusion, Escape close, focus containment

### Live Linear mobile menu

`eyeline flow https://linear.app` at `390×844` kept the four static target-size findings and added:

- `a11y.modal-escape`: the opened header menu did not close on Escape

Interactive audit time: 1,074 ms.

### SaaS dashboard / form / modal fixture

`tests/fixtures/saas-flow` is an issues dashboard with a create-issue form and a Search dialog. `eyeline flow` reported:

- `#issue-title` has no associated label
- Empty required submit produced no `aria-invalid` and no visible error
- Search dialog has no backdrop
- Focus was not contained in the dialog
- Escape did not close the dialog
- Archive disabled button contrast 2.01:1
- Competing high-attention Create issue / New issue

Offline fixtures also cover missing focus rings (`focus-missing`), unlabeled/silent forms (`form-broken`), and a broken menu dialog (`modal-broken`).

## Remaining judgment calls

- Linear's 32px Sign up / Get started / Contact sales pills are real 44px misses on a phone. Whether a marketing site should grow those pills is a constitution decision.
- New Workbench at 134×20px fails the 24px compact floor.
- HN still produces many real gray-meta findings; the report groups them after 8 examples per principle.
- Guardian occlusion is correct for the first viewport, where the donation overlay is open.
- Interactive audits mutate page state after the static screenshot, so annotated PNGs show the pre-flow viewport with flow findings listed in the report.

## Offline regressions

`npm test` stays offline and now also covers:

- `tests/fixtures/mobile-mock` — mock UI, footer links, and inline paragraph links stay off the mobile target list; the 32px Sign up pill still flags
- `tests/fixtures/focus-missing` — keyboard focus without a visible indicator
- `tests/fixtures/form-broken` — unlabeled fields, silent invalid submit, disabled button that still looks enabled
- `tests/fixtures/modal-broken` — menu dialog without backdrop, Escape, or focus containment
- `tests/fixtures/saas-flow` — dashboard + form + search modal scenario
