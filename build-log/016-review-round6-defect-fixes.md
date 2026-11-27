# Build Log 016 — Review round 6: seven defect fixes across history, storage, main, sankey

- Type: fix
- Phase: 3 (hardening of the integrated Application History)
- Workflow: flux-fix scenario 2, three parallel sub-agents (history / storage+main / sankey) → semantic recheck → report writeback

## What changed
All seven open findings were fixed with minimal patches; 7/7 reached the double-green bar.

### Security — stored XSS via imported data (`js/history.js`, P0)
- The record `id` flowed unescaped into `aria-controls` and the expanded row's `id`; `outcome.type` was concatenated into class names.
- `detailId` now passes through `esc()`, and a new `outcomeTagClass()` maps the outcome to the two fixed class strings (`rejected`/`withdrawn`) — the external value never reaches HTML. Other attribute interpolations were audited and were already escaped.

### Domain invariants (`js/history.js`, P0)
- **Offer is terminal**: records sitting at `s-offer` with no outcome no longer render Add/Create-stage controls, and `addEvent`/`createStageAndLog` carry write-path guards that alert and return. Reopening still works explicitly by removing the Offer event.
- **Date single source**: editing the application date now syncs `stageHistory[0].date` (the Applied event) in the same save, so the timeline and Summary weekly/recent views stop using the stale date.

### Multi-tab concurrency (`js/storage.js` + `js/main.js`, P0)
- Each tracked key keeps a raw on-disk snapshot. Before every save, a mismatch means another tab wrote first: the external array is merged by stable id (local edits kept, foreign additions adopted), a `job-hunter:external-change` event is dispatched, and the write proceeds on the refreshed array.
- The native `storage` event reloads foreign writes (unreadable payloads ignored); `main.js` re-renders the active view on the custom event. No new dependencies; boolean save semantics and L010 rollbacks preserved.
- Known limitation (accepted for a static local app): simultaneous edits to the *same* record id in two tabs resolve last-write-wins per id, and a deletion in one tab can be reintroduced by a save in a stale tab. A future hardening could add an explicit conflict prompt.

### Import robustness (`js/storage.js` + `js/main.js`, P0)
- New `normalizeImport()` validates and normalizes the whole backup **before any write**: object shapes, string core fields, event `stageId`/`date`, whitelisted outcome type, stage-library entries; missing record/event ids are regenerated in the existing uid style. Anything invalid throws with storage untouched.
- If rendering still fails after a successful write, `store.replaceSnapshot()` restores both keys and memory; `main.js` wraps the post-import render in try/catch with an explicit "import undone" alert.

### Quality / consistency
- `visibleRecords` filter split into `matchesText`/`matchesStage`/`matchesOutcome` predicates — cyclomatic complexity back under the lint threshold, behavior identical (90-case equivalence harness).
- Sankey: the remaining four `startsWith('sk-')` sink checks (column placement, column sort, both link-label sides) now use the `isSinkId` whitelist, so an imported `sk-custom` id behaves as a normal stage instead of a terminal sink with an `undefined` label.

## Files touched
- `js/history.js`, `js/storage.js`, `js/main.js`, `js/sankey.js`
- Docs: this entry, `state.md`, `lesson.md` (L016, L017)
- No dependency additions; no record/stage schema changes.

## Verification
- `node --check --input-type=module` passes for all modules.
- New stub-DOM smoke (`tmp/app-smoke-r6.mjs`, 9 sections): XSS attribute/class neutralization; Offer terminal render + write guards; date edit syncing through the real modal submit; cross-tab merge (`r-a,r-b,r-c` all survive) and external-change event; storage-event reload plus bad-payload isolation; six malformed imports rejected before any disk mutation, missing ids regenerated; `replaceSnapshot` restores disk + memory; `sk-custom` lands on a normal column (999 fallback), never a sink; regression render of the r5 fixture set.
- Round-5 smoke still passes. Round-4 smoke is retired: its seeded-data assertions predate the D018 empty-start v3 storage; its security/rollback/conservation coverage lives on in r6.
- flux-fix Phase B: 7/7 `location_hit` + `pattern_eliminated`; internal report schema-valid; upstream review report writeback limited to `status`/`fix_summary`/`fix_diff` and re-rendered.
- HTML tag balance OK; changed modules serve 200 with correct MIME from the local preview server.

## Follow-ups
- Push requires explicit confirmation; then verify on the live Page.
- Consider a user-visible conflict prompt if same-id multi-tab edits become a real workflow.
