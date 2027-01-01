# eyeline real-web calibration (v4)

Live Playwright runs of `eyeline` 4.0.0 against public pages. Deterministic layers only. Each URL was reviewed at desktop `1440×900`, mobile `390×844`, `prefers-color-scheme: dark`, `--color-scheme both`, and `--reflow` (1280×720 at 200% zoom, with a 640×360 fallback). Finding counts are after the engine's per-principle cap (8 examples plus one grouped overflow row).

v3 baseline is `benchmarks/real_web_v3/report.md`. v4 keeps mobile precision and extract speed, then adds scheme parity, WCAG 1.4.10 reflow, and live SPA/docs hardening.

Reddit (`https://www.reddit.com`) returned a network-security block page in this environment, so Amazon replaced it as the fifth live target. Stack Overflow initially served Cloudflare's "Just a moment..." interstitial; v4 now waits that challenge out and fails the run if the block screen remains.

## Live matrix

| URL | Mode | Findings | Extract ms | Archetype | Title / notes |
|---|---|---:|---:|---|---|
| https://docs.stripe.com | desktop | 2 | 164 | article_docs | 12×12 info icon and 12×19 code control |
| https://docs.stripe.com | mobile | 1 | 60 | article_docs | Home menu 74×24, below the 44px primary floor |
| https://docs.stripe.com | dark | 3 | 140 | article_docs | Page stayed light (`scheme.no-dark-adapt`) |
| https://docs.stripe.com | both | 3 | 110 | article_docs | Same dark-adapt miss after the light pass |
| https://docs.stripe.com | reflow | 0 | 35 | article_docs | Docs homepage reflowed cleanly |
| https://developer.mozilla.org/en-US/docs/Web/CSS | desktop | 0 | 190 | article_docs | 5,125 DOM nodes, 29 shadow roots |
| https://developer.mozilla.org/en-US/docs/Web/CSS | mobile | 4 | 27 | article_docs | 30–34px header controls |
| https://developer.mozilla.org/en-US/docs/Web/CSS | dark | 0 | 200 | article_docs | Dark canvas adapted; no scheme findings |
| https://developer.mozilla.org/en-US/docs/Web/CSS | both | 0 | 164 | article_docs | Light and dark passes both clean |
| https://developer.mozilla.org/en-US/docs/Web/CSS | reflow | 0 | 24 | article_docs | Sidebar collapsed; no overflow |
| https://github.com/ahmadshah2103/research-loop/issues | desktop | 0 | 84 | dense_reference | Clean first viewport |
| https://github.com/ahmadshah2103/research-loop/issues | mobile | 9 | 47 | dense_reference | 24–32px header/filter controls vs 44px |
| https://github.com/ahmadshah2103/research-loop/issues | dark | 0 | 68 | dense_reference | GitHub dark theme adapted |
| https://github.com/ahmadshah2103/research-loop/issues | both | 0 | 69 | dense_reference | No dark-only contrast regressions |
| https://github.com/ahmadshah2103/research-loop/issues | reflow | 0 | 36 | dense_reference | Repo nav wrapped without overlap |
| https://stackoverflow.com/questions | desktop | 14 | 119 | dense_reference | Cookie banner occlusion, 11px type, 12–13px tags |
| https://stackoverflow.com/questions | mobile | 21 | 77 | dense_reference | Cookie banner plus compact mobile targets |
| https://stackoverflow.com/questions | dark | 13 | 152 | dense_reference | Page stayed light under dark scheme |
| https://stackoverflow.com/questions | both | 13 | 114 | dense_reference | Same light canvas after the dark reload |
| https://stackoverflow.com/questions | reflow | 10 | 102 | dense_reference | Cookie banner covered tabs and the first question |
| https://www.amazon.com | desktop | 1 | 132 | dense_reference | 11px sign-in tooltip |
| https://www.amazon.com | mobile | 5 | 62 | dense_reference | Compact header targets; avatar clip/contrast check |
| https://www.amazon.com | dark | 2 | 129 | dense_reference | Homepage stayed light |
| https://www.amazon.com | both | 2 | 129 | dense_reference | Same dark-adapt miss |
| https://www.amazon.com | reflow | 6 | 84 | dense_reference | 369px overflow, nav overlap IoU 0.49, clipped controls, Sign in off-canvas |

25/25 jobs completed. Every extract stayed under **300 ms**. The slowest extract was MDN dark at **200 ms**.

## Dark / light scheme parity

`--color-scheme dark` launches Chromium with `colorScheme: 'dark'`. `--color-scheme both` reviews light, reloads with dark media, then runs the scheme audit and a dark-only contrast diff.

| URL | Dark result | What the screenshot showed |
|---|---|---|
| MDN CSS docs | 0 scheme findings | Dark canvas, readable sidebar, light-on-dark body text |
| GitHub issues | 0 scheme findings | GitHub dark theme, no hardcoded light cards |
| Stripe docs | `scheme.no-dark-adapt` | Homepage stayed white with dark text |
| Stack Overflow questions | `scheme.no-dark-adapt` | Questions index stayed light; theme did not follow `prefers-color-scheme` |
| Amazon homepage | `scheme.no-dark-adapt` | Storefront stayed light |

Offline fixtures cover the harder regressions: `tests/fixtures/dark-broken` keeps a white card, a white input with near-white text, and a dark SVG mark after the page canvas switches to dark. `tests/fixtures/dark-good` stays clean under `--color-scheme both`.

## 200% zoom / WCAG 1.4.10 reflow

`--reflow` sets `1280×720`, applies CSS `zoom: 2`, and falls back to `640×360` if the layout viewport does not shrink. Checks: horizontal overflow, overlapping nav/header items, clipped buttons/dialogs, and CTAs that leave the viewport.

| URL | Reflow findings | Notes |
|---|---|---|
| Stripe docs | 0 | Mobile-style docs chrome, CTA still visible |
| MDN CSS | 0 | Article reflowed; no horizontal scroll |
| GitHub issues | 0 | Repo tabs wrapped |
| Stack Overflow | cookie-banner occlusion + 11px type | Banner covered Newest/Active/Unanswered and the first title |
| Amazon | overflow 369px, nav overlap, clipped controls, Sign in off-canvas | Header search/account chrome collided; carousel controls clipped |

`tests/fixtures/reflow-broken` recalls overflow, overlapping nav, a clipped dialog, and a missing CTA. `tests/fixtures/reflow-good` stays clean.

## Live false positives fixed in this pass

The first v4 live sweep scored real pages, then the engine was tightened:

- **MDN sticky sidebar occlusion.** Sidebar links were reported as overlapped by `#main-sidebar` even though they were visible. Hit-testing now treats a sticky/fixed ancestor that contains the target as chrome, not an overlay. MDN desktop/dark/both dropped from 9+ occlusion findings to 0.
- **Skip-link occlusion.** Stripe docs flagged visually hidden "Skip to content" as covered. Skip/jump links are excluded from occlusion, matching the existing clip skip.
- **Docs archetype.** Stripe docs and MDN were scored as landings, which produced compact 20–22px nav target spam and competing-CTA noise on equal guide cards. Docs hosts now classify as `article_docs`. Stripe desktop fell from 11 findings to 2 real tiny controls.
- **Link-heavy indexes.** Stack Overflow's large `h1` classified the questions list as a landing page. Pages with 40+ collected links now stay `dense_reference`, so 23px question titles and competing question links are not treated as marketing CTAs.
- **Intentional line-clamp.** SO excerpts use `-webkit-line-clamp: 2`. Those previews are no longer `layout.text-clip` failures.
- **Collapsed flyout chevrons.** Amazon exposed 8×4 language/account/Prime buttons beside the real 50px controls. Targets smaller than 12×12 are skipped.
- **Blocked shells.** Cloudflare "Just a moment..." and Reddit's network-security page used to return empty clean reviews. The loader now waits, then fails if the interstitial remains.
- **Reflow CTA matching.** A broad `save|buy|continue` text match treated Amazon sale cards as primary CTAs. Reflow CTA checks now require a submit control, a primary/cta class, or a short action label such as Sign in.
- **Page-level annotations.** Full-viewport findings such as `scheme.no-dark-adapt` and `layout.reflow-overflow` now draw a corner label instead of being skipped.

## Extract latency

| URL | Viewport | Shadow roots | Extract ms |
|---|---|---:|---:|
| MDN CSS | desktop | 29 | 190 |
| MDN CSS | dark | 29 | 200 |
| Stripe docs | desktop | 0 | 164 |
| Stack Overflow | dark | 0 | 152 |
| Amazon | desktop | 0 | 132 |
| GitHub issues | desktop | 0 | 84 |
| Amazon | reflow | 0 | 73 |
| MDN CSS | reflow | 20 | 24 |

v3 GitHub desktop extract was 191 ms. v4 keeps that budget on larger docs DOMs: MDN 190 ms, Stripe 164 ms.

## Remaining judgment calls

- Stripe's 12×12 info icon and 12×19 code control are real 24px desktop misses. Whether docs chrome should grow those icons is a constitution decision.
- GitHub mobile 32px header/filter buttons fail the 44px primary floor. They match GitHub's compact app chrome.
- MDN mobile 30–34px header buttons are the same class of miss.
- Stack Overflow's cookie banner is a real first-viewport occlusion. Dismissing it is a site choice; the finding is correct for an uncleared banner.
- Amazon 200% reflow overflow is a real WCAG 1.4.10 failure on the homepage header/carousel.
- Sites that ignore `prefers-color-scheme` and stay light are reported as `scheme.no-dark-adapt`. That is a parity miss, not an invisible-text regression.

## Offline regressions

`npm test` stays offline and now also covers:

- `tests/fixtures/dark-broken` — hardcoded light card/input and a dark logo in dark mode
- `tests/fixtures/dark-good` — scheme-aware page stays clean under `--color-scheme both`
- `tests/fixtures/reflow-broken` — 200% overflow, overlapping nav, clipped dialog, missing CTA
- `tests/fixtures/reflow-good` — wrapping layout stays clean at 200% reflow

`npm run typecheck`, `npm run lint`, `npm run build`, and `npm test` all passed after the live fixes (32/32 tests).
