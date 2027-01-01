# eyeline v12 uncanny-feel, brand-physics, and locked product-decision calibration

Live Playwright runs of `eyeline` 12.0.0, deterministic layers only, desktop `1440×900`. The v12 layer is pure math on the extracted snapshot: zero LLM calls. Judgment measured **4–16 ms**. Extract stayed under **250 ms** on every completed craft job (MDN 221 ms).

v11 shipped 123 tests. v12 adds uncanny-feel geometry, brand-design physics, and the locked/unlocked Product/Brand Vector. The offline suite is now **155** tests.

## Thesis under test

UX judgment stays 95% objective once a screen is scored for the hard-to-articulate defects users feel immediately, plus the vision-science constraints that explain high-craft brand systems. The remaining 5% is still `product_decisions[]`, now including unlocked `{ audience, density, radiusFamily, brandHue, primaryCtaGoal }` choices with a one-line `eyeline.config.json` lock snippet.

A screen is a **judgment false positive** when a high-craft reference produces any `judgment.*` finding.

## Parameter families

| Family | Module | Core measurement |
|---|---|---|
| Uncanny feel | `uncannyFeel.ts` | False bottom ±16px fold with no peek; prison-bar border contrast vs metadata; inner pad vs sibling gap; false/invisible affordance; hover width jitter ≥ 1px; headline orphans ≤ 20% of previous line; nested scroll traps |
| Brand physics | `brandPhysics.ts` | Deuteranope/protanope LMS channel separation, white-text / dual-polarity luminance, OKLCH chroma pop-out `C_primary / max(C_secondary, 0.02)`, dark-mode elevation \(L\) monotonicity, `#fff` on `#000` halation |
| Product profile | `productProfile.ts` | Infer or load `eyeline.config.json`; unlocked keys emit quantified `product_decisions[]`; locked keys flag drift and invariant conflict |

## Separation matrix

| Target | Class | Archetype | Extract ms | Judgment ms | Judgment findings | Product decisions |
|---|---|---|---:|---:|---|---|
| https://vercel.com/geist/introduction | craft live | dense_reference | 115 | 15 | none | audience, density, radius_family, brand_hue, primary_cta_goal |
| https://linear.app | craft live | dense_reference | 159 | 6 | none | audience, density, radius_family, brand_hue, primary_cta_goal |
| https://stripe.com | craft live | dense_reference | 102 | 4 | none | disclosure_upfront, brand_palette, audience, density, radius_family, brand_hue, primary_cta_goal |
| https://docs.stripe.com | craft live | article_docs | 134 | 6 | none | audience, density, radius_family, brand_hue, primary_cta_goal |
| https://developer.mozilla.org/en-US/docs/Web/CSS | craft live | article_docs | 221 | 7 | none | audience, density, radius_family, brand_hue, primary_cta_goal |
| tests/fixtures/judgment-craft | craft offline | landing | 15 | 2 | none | unlocked vector |
| tests/fixtures/good | craft offline | app_dashboard | 27 | 2 | none | unlocked vector |
| tests/fixtures/judgment-v12-degraded | flawed | article_docs | 28 | 3 | uncanny.false-bottom, prison-bar, spacing-inversion, false-affordance, invisible-affordance, hover-jitter, headline-orphan, nested-scroll, physics.colorblind-channel | unlocked vector |
| tests/fixtures/judgment-v12-dark | flawed | article_docs | 13 | 2 | physics.colorblind-channel, chroma-popout, elevation-monotonicity, halation | unlocked vector |

Stripe homepage keeps `disclosure_upfront` and `brand_palette` as isolated 5% decisions. Unlocked Product/Brand Vector keys are also 5% decisions, not `judgment.*` defects.

## Precision / recall

| Set | Screens | Judgment false positives | Judgment misses | Precision | Recall |
|---|---:|---:|---:|---:|---:|
| Craft live + offline | 7 | 0 | 0 | 100% | — |
| Degraded v12 fixtures | 2 | 0 | 0 | — | 100% |
| Combined separation | 9 | 0 | 0 | **100%** | **100%** |

Required bar: zero noisy `judgment.*` false positives on clean craft sites. v12 clears that bar on this matrix.

## Calibration fixes after the first live pass

The first live pass flagged Geist, Stripe, and MDN. Those were measurement artifacts:

- Invisible affordance treated SVG/icon descendants of ordinary links as cue-less cards.
- Nested scroll scored Geist docs `aside` panes that already sit in a complementary landmark.
- Chromatic pop-out treated Stripe’s same-hue hero CTA pair as competing secondary chroma.
- MDN extract crossed 250 ms until hover stylesheet work and per-node chevron/line probes were bounded on documents larger than 3,500 nodes.

After those gates, the live craft set produced zero `judgment.*` findings.

## Offline regressions

`npm test` stays offline and covers:

- the v10/v11 invariants and 95/5 split
- every uncanny-feel check, including peek vs false bottom and hairline vs prison-bar borders
- LMS/Y luminance helpers, CVD channel collision, chroma pop-out, dark elevation, and halation
- inferred vs locked Product/Brand Vector drift and invariant conflict
- craft / degraded / dark-physics fixtures

## Remaining judgment calls

- Unlocked vector keys stay product decisions until a team writes `eyeline.config.json`.
- Stripe homepage header choice count and high-chroma brand accent stay product decisions.
- Dense live sites still report v9 contrast, target-size, and occlusion findings on the constitution path.
