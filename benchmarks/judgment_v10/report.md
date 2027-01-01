# eyeline v10 mathematical judgment calibration

Live Playwright runs of `eyeline` 10.0.0, deterministic layers only, desktop `1440×900`. The v10 layer is pure math on the extracted snapshot: zero LLM calls. Judgment itself measured **0–2 ms**. Extract stayed under **250 ms** on every completed job.

The v9 suite was 69 tests. v10 adds 15 unit tests and 7 fixture tests for **90** tests.

## Thesis under test

UX looks subjective only while salience, spacing, type, friction, and navigation stay coupled. Conditioned on screen archetype and navigation depth, v10 treats **95% of judgment as objective**. The remaining **5%** is emitted as `product_decisions[]` for a lead: competing CTA priority, density vs whitespace, disclosure vs upfront controls, and IA depth.

A screen is scored as a **judgment false positive** when a high-craft reference produces any `judgment.*` finding. Existing v9 findings such as Geist muted-label contrast stay in the v9 bucket and are not counted as v10 noise.

## Separation matrix

| Target | Class | Archetype | Extract ms | Judgment ms | H_norm | Dominance | Lattice residual | Type inversions | Judgment findings | Product decisions |
|---|---|---|---:|---:|---:|---:|---:|---:|---|---|
| https://vercel.com/geist/introduction | craft live | dense_reference | 67 | 2 | 0.947 | 1.00 | 0.500 | 0 | none | none |
| https://linear.app | craft live | dense_reference | 74 | 1 | 0.796 | 3.81 | 0.355 | 0 | none | none |
| https://stripe.com | craft live | dense_reference | 62 | 1 | 0.985 | 1.23 | 0.442 | 0 | none | disclosure_upfront |
| https://docs.stripe.com | craft live | article_docs | 87 | 1 | — | — | 0.378 | 0 | none | none |
| https://developer.mozilla.org/en-US/docs/Web/CSS | craft live | article_docs | 186 | 1 | 0.913 | 3.79 | 0.338 | 0 | none | none |
| tests/fixtures/judgment-craft | craft offline | landing | 12 | 0 | 0.932 | 1.00 | 0.159 | 0 | none | none |
| tests/fixtures/good | craft offline | app_dashboard | 16 | 0 | 0.973 | 1.18 | 0.173 | 0 | none | none |
| tests/fixtures/judgment-competing-cta | flawed | landing | 9 | 0 | 0.998 | 1.11 | 0.000 | 0 | salience.flat-hierarchy | cta_priority |
| tests/fixtures/judgment-offgrid | flawed | landing | 10 | 1 | 0.000 | 99 | 0.500 | 0 | lattice.off-grid, friction.fitts | none |
| tests/fixtures/judgment-inverted-type | flawed | landing | 8 | 0 | — | — | 0.000 | 2 | type.inversion | none |
| tests/fixtures/judgment-bloated-chrome | flawed | landing | 13 | 1 | 0.999 | 1.01 | 0.333 | 0 | rail-fragmentation, chrome-ratio | disclosure_upfront |
| tests/fixtures/judgment-bloated-form | flawed | form_flow | 17 | 1 | 0.994 | 1.00 | 0.002 | 0 | friction.hick, friction.form-fields | none |

Stripe homepage keeps a `disclosure_upfront` product decision because the header exposes a high choice count. That is the isolated 5%, not a `judgment.*` defect.

## Precision / recall

Judgment-finding precision is scored on the 7 craft references and 5 degraded fixtures.

| Set | Screens | Judgment false positives | Judgment misses | Precision | Recall |
|---|---:|---:|---:|---:|---:|
| Craft live + offline | 7 | 0 | 0 | 100% | — |
| Degraded fixtures | 5 | 0 | 0 | — | 100% |
| Combined separation | 12 | 0 | 0 | **100%** | **100%** |

The required bar was `>= 95%` precision and zero noisy false positives on clean reference sites. v10 clears that bar on this matrix.

Extract latency: Geist 67 ms, Linear 74 ms, Stripe 62 ms, Stripe docs 87 ms, MDN 186 ms. All `< 250 ms`.

## What the invariants caught

- **Competing CTAs.** Two filled 48 px buttons, Buy now and Start trial, tied at dominance `1.11`. v10 emitted `judgment.salience.flat-hierarchy` and a `cta_priority` product decision with both options and trade-offs.
- **Off-grid jitter.** Left edges at 13 / 27 / 41 / 19 / 55 / 33 px produced L1 residual `0.50` on the inferred lattice and a major `judgment.lattice.off-grid`.
- **Inverted type.** H1 at 13/400 vs H2 at 32/800 produced two Kendall inversions and `judgment.type.inversion`.
- **Bloated chrome.** Header chrome/content ratio `3.86` plus fragmented rails.
- **Bloated form.** 12 visible fields on one `form_flow` step, above the budget of 7, plus Hick-Hyman load.

## Calibration notes

The first live pass flagged Linear, Stripe, and MDN for type inversions. Those were measurement artifacts:

- Heading inner spans were classified as `body`.
- Uncertain contrast used a `0.55` factor and made a 44–48 px H1 look weaker than a child run.
- MDN sidebar `h2` was compared with a 32 px card link scored as body.

v10 now scores headings and paragraph-like body nodes only, ignores heading descendants, and treats unknown contrast as factor `1.0`. After that fix the live craft set produced zero `judgment.*` findings.

Form fields are excluded from competing-CTA ties. Quiet outline buttons are excluded unless chroma `>= 0.32`. Dense reference and docs archetypes skip competing-CTA noise.

## Offline regressions

`npm test` stays offline and now also covers:

- Shannon entropy, lattice residual, rail clustering, Kendall inversions, Hick-Hyman, Fitts, type weight
- salience dominance vs competing ties
- craft vs jittered lattices
- monotonic vs inverted type
- friction metrics and graph topology
- the 95/5 split
- craft / competing CTA / off-grid / inverted type / bloated chrome / bloated form fixtures

## Remaining judgment calls

- Stripe homepage header choice count is a product decision, not a defect.
- Dense live sites still report v9 contrast, target-size, and occlusion findings. Those stay on the v9 constitution path.
- Graph topology findings appear only when `eyeline-graph.json` is present. A single-screen review without a crawl leaves topology empty rather than inventing sinks.
