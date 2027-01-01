# eyeline real-web calibration (v2)

Live Playwright runs of `eyeline` against public pages at desktop `1440×900` and mobile `390×844`. Deterministic layers only. Each reported finding count is after the engine's per-principle cap (8 examples plus one grouped overflow row).

v1 baseline is the earlier `ux-critic` live pass on the same viewports. Guardian and eBay were added in v2 as messy/ad-heavy substitutes after CNN bot-blocked the v1 runner. Wikipedia mobile in v1 was rate-limited (12 visible nodes).

## Calibration table

| URL | Viewport | DOM nodes | Visible nodes | Shadow roots | Extract ms | Archetype | v2 findings | v1 findings | What changed |
|---|---|---:|---:|---:|---:|---|---:|---:|---|
| https://linear.app | desktop | 2668 | 92 | 0 | 952 | landing | 1 | 28 | Dropped 26 `lch()`/hidden-chrome contrast false positives. Remaining: `New Workbench` 164×20px. |
| https://linear.app | mobile | 2637 | 60 | 0 | 553 | landing | 27 | 45 | Contrast FPs gone. Remaining 32px header/CTAs, 8px mock-UI labels, cramped mock controls. |
| https://stripe.com | desktop | 3116 | 55 | 0 | 263 | landing | 1 | 7 | Hero is `needs_visual_check` (mix-blend + wave), not a hard AA fail. Buried duplicate `h1` ignored. |
| https://stripe.com | mobile | 3121 | 44 | 0 | 231 | landing | 5 | 4 | Real 25–40px logo/menu/customer-logo targets. Naive competing-attention FP gone. |
| https://vercel.com | desktop | 1349 | 33 | 1 | 731 | landing | 0 | 1 | Header-overload FP gone. Shadow DOM extracted. |
| https://vercel.com | mobile | 1349 | 16 | 1 | 548 | landing | 4 | 1 | Real 32–40px logo and CTA targets. |
| https://news.ycombinator.com | desktop | 782 | 287 | 0 | 374 | dense_reference | 27 | 765 | No naive link-spam. Real 3.54:1 gray meta, 9–11px type, 14×10 upvote targets, grouped. |
| https://news.ycombinator.com | mobile | 782 | 177 | 0 | 261 | dense_reference | 27 | 471 | Same real dense-reference issues under the 44px / 12px mobile floors. |
| https://en.wikipedia.org/wiki/Human–computer_interaction | desktop | 3850 | 156 | 0 | 2359 | dense_reference | 4 | 52 | Skip-link, citation, and header FPs gone. Remaining 22px hide buttons and 35×13px notice link. |
| https://en.wikipedia.org/wiki/Human–computer_interaction | mobile | 2091 | 45 | 0 | 504 | dense_reference | 1 | 6 | Page loaded fully. Remaining: Talk tab 28×19px. |
| https://github.com/ahmadshah2103/research-loop | desktop | 2452 | 187 | 22 | 5331 | dense_reference | 2 | 31 | Skip-link/clip FPs gone. 22 shadow roots. Remaining 29×20 and 31×19 targets. |
| https://github.com/ahmadshah2103/research-loop | mobile | 2452 | 78 | 22 | 2279 | dense_reference | 9 | 25 | Real 24–32px header/tab targets. Nested overlap FPs gone. |
| https://www.bbc.com | desktop | 2880 | 53 | 0 | 759 | dense_reference | 6 | 1 | Caught `#subliminal-banner` covering headlines; v1 missed occlusion. 10px ad label. |
| https://www.bbc.com | mobile | 2878 | 20 | 0 | 405 | dense_reference | 3 | 0 | Real 30px menu/search and 32×20 account targets. Nested Sign-in overlap FP gone. |
| https://www.theguardian.com/international | desktop | 5325 | 84 | 0 | 1716 | dense_reference | 9 | n/a | Donation overlay covers nav/CTAs. 5.3k DOM nodes extracted in 1.7s. |
| https://www.theguardian.com/international | mobile | 5289 | 66 | 0 | 1432 | dense_reference | 11 | n/a | Same overlay occlusion plus 36px overlay/header targets. |
| https://www.ebay.com | desktop | 2264 | 89 | 0 | 2792 | dense_reference | 1 | n/a | Survived error-page → challenge interstitial. Remaining: 11px Advanced link. |
| https://www.ebay.com | mobile | 2835 | 60 | 0 | 6093 | dense_reference | 15 | n/a | App-banner occlusion, 40px search field, photo-caption `needs_visual_check`. Nested `tabindex` fragments ignored. |

## Real bugs caught

- **Stripe hero contrast is visually dependent.** The visible heading uses `mix-blend-mode: hard-light` over a wave image. v2 emits one `a11y.contrast.needs-visual-check` instead of a deterministic AA fail or four duplicate heading/footnote hits.
- **BBC subscribe banner** (`#subliminal-banner`) physically covers story headlines. `elementsFromPoint` hit-testing reports `layout.occlusion`.
- **Guardian donation overlay** covers Edition/News/Opinion and the rest of the header. Same occlusion path.
- **eBay app-install banner** covers “Trending in Sneakers” and product titles on mobile. Photo captions sit on imagery and are marked `needs_visual_check`.
- **Hacker News** gray metadata is 3.54:1, subtext is 9–11px, and upvote arrows are 14×10px. Dense-reference scoring keeps those real issues and drops “too many links.”
- **Mobile 44×44 / 12px floors** surface short header links and CTAs on Linear, Stripe, Vercel, GitHub, BBC, Wikipedia, and eBay.
- **Wikipedia / GitHub** 22px hide toggles and compact file-row actions remain as desktop pointer-target findings.

## False positives eliminated vs v1

- Linear `lch()` / `oklch()` text parsed as black (`1.11:1`) — canvas color fallback.
- Contrast scored on hidden icon chrome, skip links, `sr-only` text, `opacity: 0`, and off-screen carousel slides.
- Ancestor opacity multiplied into foreground alpha, inventing contrast failures on faded chrome.
- Text over CSS gradients, photos, video, canvas, or `mix-blend-mode` scored as if `background-color` were the painted pixels.
- Stripe’s buried green duplicate `h1` (`rgb(129, 184, 26)`) scored instead of the visible blended heading.
- Footnote `sup` / punctuation-only nodes emitted as separate contrast findings.
- Wikipedia/HN/GitHub hit with header-overload, density, citation-target, and skip-link clip spam.
- BBC nested `<a><button>` Sign-in counted as overlapping controls.
- eBay install-banner inner `tabindex="0"` fragments counted as separate 17–20px targets.
- Marketing landings classified as `dense_reference` because the mobile `h1` was 24–34px.
- `networkidle` hangs replaced with `domcontentloaded` plus a bounded font/image/animation settle.
- eBay desktop `Error Page` → `Pardon Our Interruption` navigation no longer destroys the extract.

## Remaining judgment calls

- Linear mobile flags 8px labels inside the product mock. Those measurements are real; whether a marketing mock must meet the 12px body floor is a constitution decision.
- HN still produces many real gray-meta findings; the report groups them after 8 examples per principle.
- Guardian/BBC occlusion is correct for the first viewport, where the overlay is open. A later scroll or dismiss can clear it.
- Deterministic checks still stop at objective signals. Final judgment stays collaborative with `eyeline.config.yaml`.

## Offline regressions

`npm test` stays offline and covers the live bugs above with fixtures:

- `tests/fixtures/gradient` — gradient contrast → `needs_visual_check`
- `tests/fixtures/image-contrast` — caption over a photo
- `tests/fixtures/lch-contrast` — modern `lch()` colors
- `tests/fixtures/stacked-heading` — buried duplicate heading
- `tests/fixtures/occlusion` — sticky cookie banner
- `tests/fixtures/sronly` — sr-only / skip / opacity 0 / off-screen slides
- `tests/fixtures/mobile-targets` — 44px + overflow at `390×844`
- `tests/fixtures/nested-controls` — nested `tabindex` inside a banner link
- `tests/fixtures/dense-reference` — link-heavy archetype, no naive target spam
