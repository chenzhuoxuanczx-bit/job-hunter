# Build Log 013 — Real app shell + Summary tab (first index.html)

- Type: feature / Phase 1
- Phase: 1 (App shell + Summary)

## What changed
The project moved from standalone demos to a real deployable application: native ES-module architecture (zero build step, GitHub Pages compatible), first `index.html`, hash-based tab routing, shared storage module, and the complete Summary dashboard.

### New structure
```
index.html              # shell: sidebar nav (5 tabs, 4 "soon"), 5 views, alert region
styles/base.css         # D005 design tokens, hard-surface mechanics, reduced-motion
styles/app.css          # layout, stat cards, bars, sankey, feed, responsive breakpoints
js/storage.js           # single source of truth: keys, safe writes, seed, v1→v2, export/import
js/sankey.js            # pure derived funnel (ported from demo 06, colOf-fixed)
js/summary.js           # animated counters, 6-week activity bars, recent feed, empty states
js/router.js            # hash routing (#/summary…), aria-current, heading focus on switch
js/main.js              # bootstrap + JSON backup/restore with snapshot rollback
```

### Behavior
- Summary reads only from `store.records` (L009 — no duplicated status fields): four animated stat cards (total / in progress / offers / rejected), last-6-week application bar chart, recent five applications with derived status badges, and the hand-rolled SVG Sankey funnel.
- Storage wraps localStorage with boolean success, seeds demo-06's eight records on first load, retains v1→v2 migration, and supports full JSON export/import; import validates before mutating and rolls back to a snapshot on failure (L010).
- Router keeps focus on the tab heading for keyboard users and marks the active nav item with `aria-current`.
- Tabs 2–5 render honest "coming next" placeholders describing their roadmap; the New Job Postings placeholder already names the "Tailor my resume" handoff contract.
- Responsive at 960px (sidebar → top nav, grids collapse) and 560px (single column).

## Why
Phase 1 unblocks every later tab: they now plug into shared routing, storage and design tokens instead of each demo rolling its own. The presence of `index.html` is also the prerequisite for enabling GitHub Pages.

## Files touched
- New: `index.html`, `styles/base.css`, `styles/app.css`, `js/{main,router,storage,summary,sankey}.js`
- No demo or existing file modified.

## Verification
- HTML tag-balance parser: OK on `index.html`.
- `node --check --input-type=module`: all five JS modules pass.
- Runtime smoke (L010) in stub-DOM Node harness (`/tmp/app-smoke.mjs`): store seeds 8 records / 8 stages; Sankey builds 11 nodes / 16 links; funnel conservation proven — 6 sink exits + 2 offer terminations = 8 records; all four Summary widgets render; export/import round-trip succeeds and writes both storage keys.
- HTTP verification via local server + platform proxy: all 9 assets return 200 with correct MIME (`text/javascript` for modules, `text/css` for styles); proxy confirmed twice for the HTML and once for a module.

## Follow-ups
- Enable GitHub Pages on the repo after this commit is pushed; confirm live URL.
- Phase 2: port New Job Postings UI + wire the GitHub Actions collector to `data/postings.json`.
- Phase 3: integrate the demo-06 stage timeline UI into `#view-history` against `js/storage.js`.
- Decide LLM transport for Resume Modification (D006) at tab-4 build.
- Note: ES modules require HTTP(S) serving — the app is not designed to be opened via `file://` double-click; always use the preview server or Pages.
