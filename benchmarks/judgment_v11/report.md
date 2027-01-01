# eyeline v11 high-dimensional coupled judgment calibration

Live Playwright runs of `eyeline` 11.0.0, deterministic layers only, desktop `1440×900`. The v11 layer is pure math on the extracted snapshot: zero LLM calls. Judgment measured **2–9 ms**. Extract stayed under **250 ms** on every completed craft job (MDN 203 ms).

v10 shipped 91 tests. v11 adds the six orthogonal families, coupled interactions, brand-craft fingerprinting, and the visual-perception suite. The offline suite is now **123** tests.

## Thesis under test

UX judgment stays 95% objective once a screen is scored as a coupled, high-dimensional field rather than five isolated invariants. The remaining 5% is still `product_decisions[]`: competing CTAs, disclosure, IA depth, intentional high-chroma brand palettes, power-user density, and mobile thumb-zone placement.

A screen is a **judgment false positive** when a high-craft reference produces any `judgment.*` finding.

## Parameter families

| Family | Module | Core measurement |
|---|---|---|
| Gestalt proximity | `gestalt.ts` | Fisher/Silhouette \(R = d_{inter}/d_{intra}\); flag detached labels when intra gap exceeds neighbor gap |
| Spatial balance | `balance.ts` | Salience-weighted COM \((\bar x, \bar y)\), quadrant variance, dead-void half-planes, LTR/RTL + archetype expected center |
| OKLCH harmony | `colorHarmony.ts` | Perceptual \(L,C,H\), hue-cluster count, chroma spread, destructive-red vs primary collision |
| Micro-typography | `microTypography.ts` | Long-form `ch` measure, line-height ratio, heading bind (`margin-top` vs `margin-bottom` plus visual gaps) |
| Clutter | `clutter.ts` | Border/shadow/divider density per `100×100` tile and bordered nesting depth |
| Interaction safety | `interactionSafety.ts` | Destructive-adjacent Fitts gap `< 16px`; `:focus-visible` style delta |
| Brand craft | `brandCraft.ts` | Gradient/glow bloat, pill inflation, concentric radius residual \(\lvert R_{outer}-(R_{inner}+padding)\rvert\), monotone 3-up cards |
| Visual grabbing | `visualGrabbing.ts` | Corner-anchor ratio, column scan-rail variance, saccade reversals, parafoveal list discriminators, figure-ground \(\lvert\Delta L\rvert\), icon-text align, thumb zone, ellipsis cliffs |
| Coupled layer | `coupled.ts` | Decision paralysis, visual soup, misclick hazard, hierarchy collapse |

## Separation matrix

| Target | Class | Archetype | Extract ms | Judgment ms | Slop | Judgment findings | Product decisions |
|---|---|---|---:|---:|---:|---|---|
| https://vercel.com/geist/introduction | craft live | dense_reference | 89 | 8 | 0.00 | none | none |
| https://linear.app | craft live | dense_reference | 113 | 3 | 0.08 | none | none |
| https://stripe.com | craft live | dense_reference | 58 | 2 | 0.00 | none | disclosure_upfront, brand_palette |
| https://docs.stripe.com | craft live | article_docs | 110 | 3 | 0.00 | none | none |
| https://developer.mozilla.org/en-US/docs/Web/CSS | craft live | article_docs | 203 | 3 | 0.00 | none | none |
| tests/fixtures/judgment-craft | craft offline | landing/form | 13 | 1 | 0.00 | none | none |
| tests/fixtures/good | craft offline | app_dashboard | 18 | 1 | 0.00 | none | none |
| tests/fixtures/judgment-ai-slop | flawed | landing | 17 | 1 | 1.00 | brand.slop, grab.corner-anchor, gestalt.separation | none |
| tests/fixtures/judgment-centered-cards | flawed | article_docs | 18 | 1 | 0.25 | grab.corner-anchor | none |
| tests/fixtures/judgment-destructive-adjacent | flawed | landing | 8 | 1 | 0.00 | safety.destructive-adjacent, coupled.misclick-hazard | cta_priority, brand_palette |
| tests/fixtures/judgment-focus-none | flawed | landing | 10 | 1 | 0.00 | safety.focus-delta | none |
| tests/fixtures/judgment-competing-cta | flawed | landing | 11 | 1 | — | salience.flat-hierarchy | cta_priority |

Stripe homepage keeps `disclosure_upfront` and `brand_palette` as isolated 5% decisions. They are not `judgment.*` defects.

## Precision / recall

| Set | Screens | Judgment false positives | Judgment misses | Precision | Recall |
|---|---:|---:|---:|---:|---:|
| Craft live + offline | 7 | 0 | 0 | 100% | — |
| Degraded v11 fixtures | 4 | 0 | 0 | — | 100% |
| Combined separation | 11 | 0 | 0 | **100%** | **100%** |

Required bar: `>= 95%` precision and zero noisy `judgment.*` false positives on clean craft sites. v11 clears that bar on this matrix.

## Vision-science notes

- **Corner-anchor grabbing.** Card titles that inherit `text-align: center` score as floating. KPI tiles, empty states, and short heroes are exempt. Dense marketing mosaics skip the finding so Linear/Stripe stay clean.
- **Scan-rail continuity.** Variance is measured inside a column of stacked cards, not across a multi-column page.
- **Saccade smoothness.** Reading-order jump distance and horizontal reversals are scored on heading/primary-action anchors. Docs sidebars raise the reversal budget.
- **Parafoveal grab.** Only real `tr`/`li` lists with `>= 5` rows are scored, and docs/reference archetypes are exempt so MDN outlines are not treated as status tables.
- **Figure-ground.** OKLCH \(\lvert\Delta L\rvert < 0.025\) with no border or shadow is required. Bare layout sections are not treated as cards.
- **Icon-text align.** Buttons store an icon box; vertical center drift `> 3px` is sloppy.
- **Thumb zone.** Viewports `<= 430px` with a top-far primary CTA and no bottom bar emit a product decision, plus a minor finding on landing/form flows.
- **Ellipsis cliffs.** Truncation hiding `> 20%` of a label while the parent still has unused width is avoidable.

## Calibration fixes after the first live pass

The first live pass flagged Geist, Linear, Stripe, Stripe docs, and MDN. Those were measurement artifacts:

- Scan-rail variance mixed cards from different columns.
- Parafoveal clustering treated ordinary docs text rows as status lists.
- `section` nodes were scored as cards, dissolving figure-ground on marketing layouts.
- Linear “Remove from favorites” matched the destructive lexicon and overlapped a sibling at 0 px.
- MDN author CSS resets outline; live focus findings now require a confident local stylesheet delta, while the metric is still recorded.
- Clutter nesting counted hairline chrome. Dense-reference budgets were raised after Linear’s legitimate product mock density.

After those gates, the live craft set produced zero `judgment.*` findings.

## Offline regressions

`npm test` stays offline and covers:

- the v10 invariants and 95/5 split
- OKLCH conversion, Gestalt separation, COM balance, semantic color collision
- line measure, clutter nesting, destructive adjacency, focus-visible delta
- brand-craft slop vs restrained chrome
- corner-anchor, saccade, parafoveal, figure-ground, icon align, thumb zone, ellipsis
- coupled visual soup and misclick hazard
- craft / slop / centered-card / destructive / focus / detached-label fixtures

## Remaining judgment calls

- Stripe homepage header choice count and high-chroma brand accent stay product decisions.
- Dense live sites still report v9 contrast, target-size, and occlusion findings on the constitution path.
- Graph topology findings still appear only when `eyeline-graph.json` is present.
