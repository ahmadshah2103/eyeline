# eyeline v8 navigation graph

`eyeline graph` crawled two live apps and wrote mergeable `eyeline-graph.json` maps.

## research-loop desktop

Entry: `http://127.0.0.1:1420/`, wait for `table.projects`. Depth 3, 16 screen cap, 10 triggers.

The crawl recorded 17 screens and 17 transitions, covering Overview, project detail, detail tabs, Approvals, the Settings drawer, the Engine drawer, and the New research dialog. Transition latency was 239–279 ms. Focus stayed on the trigger after each in-app click.

Scored findings: none at major or critical.

What the graph still shows:

- Detail screens and tabs have no breadcrumb and no Back control. Orientation comes from the selected sidebar project and the selected tab, so depth-2 tabs are not dead ends.
- Settings and Engine expose **Done**, so those drawers have a visible return control.
- The New research dialog has no visible Close or Done control. Escape and the underlay still dismiss it. The selected Overview or project nav stays highlighted, so the depth-2 check does not treat it as an orphan.
- The project heading is 15 px and the strongest nav chrome is 14 px, so the detail header is not weaker than the sidebar.

## MDN Web Docs

Entry: `https://developer.mozilla.org/en-US/docs/Web`. Depth 2, 8 screen cap, 8 triggers.

The crawl recorded 8 screens and 11 transitions, including the MDN home page, Blog, Accessibility, CSS, HTML, JavaScript, and a blog article. Depth-2 screens kept a breadcrumb. JavaScript also kept an active nav item. The blog article kept a breadcrumb and a back control.

Scored findings: none. Cross-document loads reset focus to the document, which is normal browser behavior and is not scored as `nav.focus-lost`. In-page hash jumps are not treated as separate screens.

`eyeline graph diff` on the saved MDN graph against itself reported 0 broken transitions, 0 lost return paths, and 0 new dead ends.
