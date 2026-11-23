# Build Log 014 — Review round 4: seven defect fixes across shell modules

- Type: fix
- Phase: 1 (hardening of the app shell)
- Workflow: flux-fix scenario 2 (review-report driven), parallel sub-agents → semantic recheck → report writeback

## What changed
All seven open code-review findings against the Phase 1 shell were fixed with minimal, behavior-compatible patches; 7/7 reached the double-green bar (fix applied + semantic recheck passed).

### Sankey correctness & security (`js/sankey.js`)
- **Terminal-column placement (P0)**: `buildSankeyModel` took the stage count via `stageOrder.length`, but `stageOrder` is a one-argument function so `.length` was always 1 — sink nodes landed on column 1 and links from later stages drew backwards. Added an explicit `stageCount` parameter, passed as `stages.length` from `renderSankey`; the returned `colOf` closure carries the same value. Backward-compatible optional parameter, no caller breakage.
- **Persistent XSS via imported stage ID (P0)**: any imported `stageHistory.stageId` starting with `sk-` was treated as a sink and concatenated unescaped into an SVG `<rect class="...">`, allowing event-attribute injection that re-rendered on every Summary load. Sink detection is now an exact-match whitelist (`isSinkId` over the three fixed SINKS values), and the rect class goes through the existing `esc()` which escapes `& < > " '`.
- **Link sort comparator (P1)**: first comparison was `a.colFrom - b.colTo` (source column of one vs target column of the other — non-antisymmetric). Corrected to `a.colFrom - b.colFrom`, then target column, then source node.

### Storage atomicity (`js/storage.js`)
- **Import rollback (P0)**: `importJSON` previously replaced the live store before persisting and wrote the two localStorage keys independently, so a quota failure on the second write left overwritten/half-written data with no rollback. It now validates into locals, snapshots both raw key values and in-memory clones, performs both writes in one try/catch, and on any failure restores both keys (using `removeItem` when the old value was absent) plus the in-memory state, returning `false`. The live store is replaced only after both writes succeed. Parse/shape validation still throws before any write.

### Dashboard metrics (`js/summary.js`)
- **Withdrawn counted as In progress (P0)**: added a generic terminal-outcome guard (`if (r.outcome) return;`) before the in-progress counter; withdrawn records now count only toward the total.
- **Withdrawn-at-offer counted as Offers (P1, second-wave finding)**: the same guard was moved ahead of the Offer branch so terminal-state classification always precedes current-stage classification. Seed offers (outcome `null`) are unaffected.

### Styling (`styles/base.css`)
- **Undefined font variable (P2)**: body referenced `var(--sans-serif)`, which is defined nowhere, invalidating the whole font-family declaration; switched to the defined `var(--sans)`.

## Why
The findings covered the three failure classes that matter most for a localStorage-driven single-page app: a broken core visualization, an injectable persistence/import path, and non-atomic multi-key writes — plus metric semantics that contradicted the stage-history facts shown elsewhere on the same screen.

## Files touched
- `js/sankey.js`, `js/storage.js`, `js/summary.js`, `styles/base.css`
- Docs: this entry, `state.md`, `lesson.md` (L012–L014)
- No new dependencies; no public function signature broke (`stageCount` is optional).

## Verification
- `node --check --input-type=module` passes for all modules.
- New stub-DOM regression smoke (`tmp/app-smoke-r4.mjs`, runtime per L010):
  - Seed stats render as total 8 / in progress 2 / offers 2 / rejected 3 (withdrawn Endowus excluded).
  - A synthetic record at `s-offer` with `withdrawn` outcome changes only the total (9), offers and in-progress stay put.
  - Malicious ID `sk-" onmouseover="alert(1)` is not accepted as a sink (exactly the three fixed sink nodes exist), appears only as `&quot;`-escaped `<title>` text, and no attribute breakout (`" onmouseover="`) or class injection occurs.
  - Funnel conservation still holds (sink exits + offer terminations == record count).
  - Simulated quota failure on the second import write restores both localStorage keys and in-memory state, returns `false`; malformed input throws before any write.
- flux-fix Phase B semantic recheck: 7/7 `location_hit=true` + `pattern_eliminated=true`; internal fix report passed schema validation; upstream review report writeback limited to `status`/`fix_summary`/`fix_diff` and re-rendered from JSON.

## Follow-ups
- Push the fix commit and enable GitHub Pages (user-confirmed in the same session).
- When Phase 3 ports the demo-06 stage UI into the shell, reuse `isSinkId`/`esc` and the import-rollback pattern rather than re-introducing prefix checks.
