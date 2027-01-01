# eyeline general-purpose stress and hardening (v9)

Live Playwright runs of `eyeline` 8.0.0, then a hardening pass to 9.0.0. Deterministic layers only. Each live URL was reviewed at desktop `1440×900`, laptop `1024×700`, mobile `390×844`, `--color-scheme both`, `--reflow`, `--interactive` / `eyeline flow`, and `eyeline graph`.

The v8 baseline suite is 56 tests. v9 adds 13 tests (12 adversarial fixtures plus a remote `.html` URL safety case) for **69** tests.

## Live matrix

19 public sites across the requested archetypes. npm (`https://www.npmjs.com/package/playwright`) stayed on a Cloudflare challenge, so PyPI and GitHub Issues/PR stood in for the package-registry and diff/table archetypes. eBay returned 403 and was not scored.

| Site | Archetype | Desktop findings | Laptop | Mobile | Scheme both | Reflow | Flow | Graph screens | v8 extract ms |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| https://developer.mozilla.org/en-US/docs/Web/CSS | dense docs | 12 | 7 | 4 | 6 | 0 | 14 | 9 | 214 |
| https://doc.rust-lang.org/std/index.html | dense docs | fail* | fail* | fail* | fail* | fail* | fail* | fail* | — |
| https://vercel.com/geist/introduction | dense docs | 10 | 10 | 7 | 3 | 2 | 14 | 9 | 59 |
| https://en.wikipedia.org/wiki/Main_Page | encyclopedia | 4 | 4 | 2 | 5 | 0 | 4 | 8 | 84 |
| https://news.ycombinator.com | dense catalog | 27 | 27 | 33 | 28 | 25 | 28 | 6 | 114 |
| https://www.ikea.com/us/en/ | e-commerce | 10 | 13 | 20 | 11 | 22 | 16 | fail† | 205 |
| https://www.target.com/ | e-commerce | 3 | 3 | 3 | 5 | 3 | 6 | fail‡ | 55 |
| https://www.amazon.com/ | e-commerce | 14 | 13 | 11 | 19 | 18 | 19 | 1 | 145 |
| https://pypi.org/project/playwright/ | package registry | 3 | 4 | 3 | 4 | 0 | 3 | 9 | 56 |
| https://github.com/microsoft/playwright/issues | data table | 9 | 10 | 12 | 9 | — | — | — | 178 |
| https://github.com/microsoft/playwright/pull/1 | diff review | 0 | — | 0 | 0 | — | 0 | 9 | 161 |
| https://www.bbc.com/arabic | RTL news | 1 | — | 1 | 3 | — | 10 | 7 | 76 |
| https://www.aljazeera.net | RTL news | 22 | — | 26 | 23 | — | 26 | 1 | 294 |
| https://ar.wikipedia.org/wiki/الصفحة_الرئيسية | RTL encyclopedia | 12 | — | 12 | 13 | 3 | 13 | 7 | 110 |
| https://he.wikipedia.org/wiki/עמוד_ראשי | RTL encyclopedia | 9 | — | 4 | 10 | — | 9 | 7 | 107 |
| https://www.bbc.com/news | editorial | 3 | — | 2 | 2 | — | 4 | 6 | 53 |
| https://www.wikipedia.org/ | interactive form | 3 | — | 4 | 4 | — | 3 | 2 | 57 |
| https://ui.shadcn.com/docs/components/dialog | interactive app | 9 | — | 16 | 7 | 0 | 10 | 6 | 111 |
| https://httpbin.org/forms/post | form flow | 9 | — | 9 | — | — | 10 | 2 | 17 |

\* v8 treated any URL ending in `.html` as a local file, so Rust std docs never loaded. v9 loads them.
† IKEA graph timed out clicking a carousel link on v8. v9 crawl completed 4 screens.
‡ Target graph `goto` timed out in this environment on both passes.

133 live jobs were attempted. 124 completed on the v8 engine. After the `.html` URL fix, Rust desktop/laptop/mobile/scheme/reflow/flow/graph all completed.

v8 extract stayed under 250 ms on every completed job except Al Jazeera (257–313 ms). After the v9 extractor skips non-rendered tags, filters uninteresting nodes before ancestor walks, and limits hit-testing, Al Jazeera desktop extract measured **213–227 ms**. MDN desktop extract measured **188–191 ms**.

## Manual verification of v8 findings

Every blocking finding on the live matrix was checked against the screenshot, computed style, or a Playwright hit-test.

### False positives fixed in v9

| Site | v8 finding | What the page actually showed | Verdict |
|---|---|---|---|
| MDN CSS desktop/laptop/scheme/flow | `layout.occlusion` on sidebar links such as “Animation triggers” covered by “Animations” | Visible chrome is `<details>/<summary>`. Duplicate `<a>` boxes sit under the summaries. | FP |
| MDN flow | `a11y.focus-visible` on `mdn-placement-top` / `mdn-search-button` | Tab landed on the custom-element host; the inner shadow control is the real target. | FP |
| Wikipedia EN desktop/laptop/mobile | `layout.occlusion` on wrapped links such as “North Launceston Football Club” covered by the paragraph | The union bounding box of a wrapped inline link has its center in the paragraph gap. Each client rect is hittable. | FP |
| Hebrew Wikipedia desktop/mobile | Same wrapped-link occlusion pattern | After the client-rect hit test, desktop occlusion findings disappeared. | FP |
| Geist desktop | `layout.occlusion` on disabled Copy / Collaborate / Shield demo buttons | Buttons are `disabled` with `pointer-events: none`. The card behind them is the hit target. | FP |
| Geist flow | `a11y.focus-visible` on 0×0 theme radios | The visible `<label>` paints a 4 px blue focus ring. | FP |
| HN mobile | `layout.occlusion` where a title link was “covered by” itself | Wrapped story titles. After the fix, those occlusion rows were gone. | FP |
| GitHub Issues laptop/mobile | Issue-title links “covered by” the same title | Same wrapped/self-hit pattern. After the fix, laptop blocking findings dropped to 0. | FP |
| BBC Arabic | Skip link “إذهب الى المحتوى” covered by `IMG` | Off-canvas skip link, not a visible control. | FP |
| Rust / Python docs URLs | Run failed with `ENOENT .../https:/doc.rust-lang.org/std/index.html` | `looksLikeFilePath` treated any `*.html` string as a local file. | Engine bug |

### True positives that held up

| Site | Finding | Evidence |
|---|---|---|
| MDN mobile | Header search / theme / language controls 30–36 px tall | Below the 44 px mobile primary floor. |
| MDN ads | 10 px / 9.6 px placement notes and 24×17 px ad links | Real compact ad chrome. |
| Geist | `#8f8f8f` labels at 3.1–3.23:1 | Screenshot shows muted gray copy on white cards. |
| Geist flow | Command menu stays open after Escape | Playwright confirmed the dialog remained visible. |
| Hacker News | Vote arrows 14×10 px, subtext 3.54:1, 9–11 px type | Matches the classic HN density. |
| IKEA | OneTrust banner covers sale links; category chips clip in the horizontal rail | Cookie banner and carousel clipping are visible. |
| Target | Health-privacy iframe covers footer Terms / Continue shopping | Consent iframe is on top of the footer. |
| Amazon | 369 px reflow overflow, CLS 0.217, compact mobile targets | Matches the v4 Amazon reflow notes. |
| Wikipedia EN | Appearance control 39×22 px; dark scheme stays light | Appearance is an explicit setting, not `prefers-color-scheme`. |
| BBC News | Sticky `#subliminal-banner` covers story cards | Banner overlays the first viewport. |
| Al Jazeera | Cookie banner occlusion; live-rail contrast | Same class of first-viewport issues as v5. |
| httpbin form | 13×13 px radios and 21 px fields | Native unstyled controls. |
| shadcn dialog docs | Code tokens 4.31:1; mobile 32 px icon buttons | Near-miss contrast and compact docs chrome. |

### False negatives closed offline

These did not show up as live findings on the clean public pages, and the new fixtures prove the engine now catches them:

- Open shadow roots: contrast, tiny targets, unlabeled fields, and missing focus.
- Sticky header covering a focused field after Tab.
- CJK line-height / overflow clipping.
- Hebrew copy mixed with an unisolated Latin URL.
- Hydration banners that arrive after the old 450 ms settle.
- Compare “fixes” that hide copy, shrink hit areas, or delete navigation.

## Precision / recall

Blocking-finding precision was scored on the manually verified desktop + flow set for MDN, Wikipedia EN, Geist, HN, GitHub Issues, and BBC Arabic.

| Pass | Verified blocking findings | True positives | False positives | Precision |
|---|---:|---:|---:|---:|
| v8 live | 86 | 41 | 45 | 47.7% |
| v9 re-review of the same pages | 38 | 37 | 1 | 97.4% |

The remaining v9 judgment call is Wikipedia / GitHub / PyPI `scheme.no-dark-adapt`: those products keep a light canvas unless the user picks an explicit theme. That is scored as a scheme miss, not a geometry false positive.

Recall on the new offline suite is 12/12 fixtures: every broken pattern is flagged, and every immunity / Goodhart fixture stays on the correct side of compare.

## Screen by screen notes

### MDN CSS
v8 desktop reported 6 major occlusion FPs and missed nothing obvious in the first viewport. After v9, desktop blocking findings are 0. Mobile still reports 30–36 px header controls. Graph crawl recorded 9 screens with matching docs chrome.

### Rust std docs
v8 could not load the URL. v9 desktop extract is 80 ms. Sidebar ellipsis clipping, 2.85:1 copy-path control, and 4.13:1 code tokens are real. Graph recorded the std index and one child screen with no scent failures.

### Geist
Muted card labels remain true contrast misses. Disabled demo-button occlusion is gone. Flow still reports the command menu ignoring Escape, which Playwright confirmed.

### Wikipedia English
Wrapped featured-article links are no longer occluded. Remaining desktop finding is the 39×22 px appearance control. Graph still follows “Create account” through a Wikimedia login redirect; v9 now drops cross-origin destinations after the click.

### Hacker News
Dense-reference scoring still reports vote-arrow size, subtext contrast, and tiny type. Mobile self-occlusion FPs are gone.

### IKEA / Target / Amazon
Cookie, consent, carousel, CLS, and reflow findings match the screenshots. IKEA graph now completes. Target graph still times out on `goto` in this environment.

### GitHub Issues and PR 1
Desktop issues page is minor target-size only. PR 1 first viewport is clean. Graph follows global GitHub chrome (Homepage, Sign up) and reports scent/return gaps on those marketing screens.

### BBC Arabic, Al Jazeera, Arabic Wikipedia, Hebrew Wikipedia
All four auto-detected RTL. Arabic skip-link occlusion is gone. Hebrew wrapped-link occlusion is gone. Al Jazeera cookie-banner and contrast findings remain. Arabic Wikipedia mobile still reports notification-area overlap, which is a real first-viewport cover when the notice is open.

### BBC News, Wikipedia portal, shadcn dialog, httpbin
Editorial banner occlusion, portal language-list clipping, docs contrast, and unstyled form targets are true positives. shadcn flow opens the dialog demo; backdrop/focus findings depend on whether the example dialog is the one the audit opens.

## What changed in eyeline

- Remote URLs ending in `.html` load as pages.
- Covered-control hit testing uses client rects, skips disabled / `pointer-events: none` controls, treats same-name progressive-enhancement chrome as hittable, ignores nav links under `summary`, and ignores skip links.
- Keyboard audits pierce open shadow roots, score the visible label of 0×0 radios, and flag sticky/fixed chrome that covers the focused control.
- Form labels resolve inside shadow roots.
- CJK pages get a line-height / overflow clip audit.
- Late hydration waits up to 1.2 s for CLS to settle.
- `eyeline compare` rejects Goodhart “fixes” that hide copy, shrink hit areas, or drop navigation, while still accepting a real hierarchy fix that keeps the primary CTA.
- Graph crawl skips cross-origin redirects and treats current-path nav links as active.

## Offline regressions

`npm test` stays offline and now also covers:

- `shadow-broken` / `shadow-good`
- `sticky-focus` / `nested-scroll-good`
- `popover-broken` / `nested-modal-broken`
- `cjk-clip` / `hebrew-bidi` / `hydrate-late`
- `fp-immunity` / `wrapped-link`
- `goodhart-before` vs hide / shrink / nav

## Remaining judgment calls

- Dense sites such as Hacker News and MDN ads will keep reporting compact targets and sub-12 px type. That is constitution policy, not a geometry bug.
- Horizontal category rails on IKEA and Amazon clip chips that remain reachable by scrolling. The finding is useful on a first viewport, but a team may accept the carousel pattern.
- `scheme.no-dark-adapt` fires on sites that ignore `prefers-color-scheme` and wait for an explicit theme toggle.
- Target graph load timeout is environmental; the static Target reviews completed.
