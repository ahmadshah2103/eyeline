# eyeline real-web calibration (v5)

Live Playwright runs of `eyeline` 5.0.0 against public pages. Deterministic layers only. RTL sites were reviewed at desktop `1440×900` and mobile `390×844`. Motion sites were reviewed with `--reduced-motion` (`prefers-reduced-motion: reduce`). Finding counts are after the engine's per-principle cap.

v4 baseline is `benchmarks/real_web_v4/report.md`. v5 keeps scheme parity and 200% reflow, then adds RTL/BiDi layout audit, reduced-motion checks, and live Cumulative Layout Shift.

## Live matrix

| URL | Mode | Findings | Extract ms | RTL | Notes |
|---|---|---:|---:|---|---|
| https://ar.wikipedia.org/wiki/تجويد | desktop | 10 | 196 | yes | Auto-detected `dir=rtl`. Compact `[تعديل]` / talk targets and 11.2px type. No RTL layout findings. |
| https://ar.wikipedia.org/wiki/تجويد | mobile | 0 | 132 | yes | RTL article reflowed cleanly. |
| https://www.aljazeera.net | desktop | 10 | 333 | yes | Cookie-banner occlusion and a 1:1 live-rail contrast miss. No RTL layout findings after carousel clipping was ignored. |
| https://www.aljazeera.net | mobile | 15 | 177 | yes | Cookie banner, compact targets, clipped labels. No RTL layout findings. |
| https://www.bbc.com/arabic | desktop | 0 | 64 | yes | RTL homepage chrome and cards. Lead promo image stayed a gray placeholder in this environment. |
| https://www.bbc.com/arabic | mobile | 0 | 65 | yes | RTL mobile homepage stayed clean. |
| https://linear.app | reduced-motion | 0 | 111 | no | 1s hero enter animations present without reduce; gone under `--reduced-motion`. |
| https://stripe.com | reduced-motion | 2 | 57 | no | Gradient contrast needs a visual check. No ignored motion or autoplay. |

8/8 requested live jobs completed. Wikipedia desktop extract was **196 ms**. BBC Arabic extracts stayed under **70 ms**. Al Jazeera desktop extract was **333 ms** on a 2,936-node homepage with heavy image/contrast sampling.

`--rtl` simulation on `https://linear.app` flipped the LTR homepage and flagged unmirrored `→` arrows plus clipped Latin strings. CLS is measured before that simulation so the `dir` flip itself is not scored as layout shift.

## RTL & BiDi layout

Auto-detect treats a page as RTL when `html`/`body` has `dir="rtl"` or Arabic/Hebrew/Urdu letters are at least 35% of the sampled letters (minimum 24). `--rtl` forces `dir="rtl"` on `html` and `body` for LTR pages.

Checks:

- hardcoded `text-align: left` on Arabic/Hebrew/Urdu body, headings, and labels (`rtl.align-left`)
- visible paint or scroll past the left viewport edge (`rtl.overflow-left`)
- physical `padding-left` / `margin-left` collisions on inputs and buttons (`rtl.physical-spacing`)
- unmirrored directional arrows/chevrons (`rtl.unmirrored-icon`)
- mixed Latin/URL truncation inside RTL containers (`rtl.bidi-clip`)

Fixes prefer logical properties: `text-align: start`, `margin-inline-start`, `padding-inline-start`, and `dir="auto"` / `<bdi>` for mixed strings.

| URL | RTL result | What the screenshot showed |
|---|---|---|
| Arabic Wikipedia Tajweed | 0 RTL findings | `dir=rtl`, right-aligned article, logical chrome |
| Al Jazeera | 0 RTL findings | RTL nav and cards; carousels clip off-canvas slides |
| BBC Arabic | 0 RTL findings | RTL header and story grid |
| Linear `--rtl` | unmirrored arrows, BiDi clip | Forced RTL left LTR arrows and truncated English labels |

## Reduced motion & CLS

`--reduced-motion` launches Playwright with `reducedMotion: 'reduce'`. The audit flags:

- infinite CSS animations, or durations over 500 ms, that still run (`motion.reduced-animation`)
- `<video autoplay>` under reduced motion (`motion.autoplay-video`)

CLS is collected with a `layout-shift` PerformanceObserver installed before navigation. Shifts with recent input are ignored. CLS ≥ 0.1 is major; ≥ 0.25 is critical. The finding cites the largest shifting element selector.

| URL | Motion / CLS | Notes |
|---|---|---|
| Linear `--reduced-motion` | 0 motion findings | Hero enter animations stopped; CLS stayed near 0 |
| Stripe `--reduced-motion` | 0 motion findings | No autoplay video; CLS 0 |
| Al Jazeera (no reduce) | live-rail pulse present | Pulse uses `motion-safe` and stopped under reduce in a follow-up probe |
| CLS fixture | `layout.cls` 0.125 | Late banner shoved `#checkout-main` and the Continue CTA |

## Live false positives fixed in this pass

- **Carousel overflow.** Al Jazeera and BBC Arabic keep off-canvas slides with `rect.left < 0` inside `overflow: hidden/scroll` rails. Overflow now uses the visible rect after ancestor clipping, so only paint that actually leaks past the left edge is flagged.
- **Chevron gap tokens.** Al Jazeera nav links use `pe-[var(--nav-row-label-chevron-gap)]`. Icon matching now requires a directional glyph or a real arrow/chevron class token, not the substring `chevron` inside a spacing variable.
- **CLS vs `--rtl`.** Forcing `dir=rtl` on Linear produced CLS 0.486 from the simulation itself. CLS is snapshotted after settle and before RTL/reflow mutations.

## Remaining judgment calls

- Wikipedia `[تعديل]` / talk links are real 24px desktop misses on a dense RTL article. Whether those compact wiki controls should grow is a constitution decision.
- Al Jazeera's OneTrust cookie banner is a real first-viewport occlusion until it is dismissed.
- BBC Arabic's lead promo image did not paint in this environment; the RTL audit still ran on the rendered chrome and cards.
- Linear `--rtl` findings are simulation results on an LTR marketing page, not claims about Linear's Arabic locale.

## Offline regressions

`npm test` stays offline and now also covers:

- `tests/fixtures/rtl-broken` — left alignment, left overflow, physical input spacing, unmirrored arrow, BiDi URL clip
- `tests/fixtures/rtl-good` — logical properties and a mirrored next icon stay clean
- `tests/fixtures/motion-broken` — infinite pulse and autoplay video under reduced motion
- `tests/fixtures/motion-good` — `prefers-reduced-motion` disables the pulse and leaves video paused
- `tests/fixtures/cls-broken` — late banner shifts the checkout CTA

`tests/unit/rtl.test.ts` covers Arabic/Hebrew/Urdu script detection and the 0.1 / 0.25 CLS thresholds.

`npm run typecheck`, `npm run lint`, `npm run build`, and `npm test` all passed after the live fixes (41/41 tests).
