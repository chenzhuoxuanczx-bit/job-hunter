# Build Log 020 — Review round 8: postings identity/concurrency, guard scope, stage ordering

- Type: fix
- Phase: 2 + 3 cross-cutting hardening
- Workflow: flux-fix scenario 2, three parallel sub-agents (postings / history / storage) → semantic recheck → report writeback

## What changed
All six open findings fixed; 6/6 double-green. The postings module underwent an identity-model refactor that resolved three P0s at once.

### Postings identity and persistence (`js/postings.js`, four findings)
- **Explicit record kinds**: local records now carry `kind: 'manual'` (user-owned full posting, deletable only via explicit Delete) or `kind: 'overlay'` (triage status/notes for a collected row, holding only identity + status + notes). Legacy records without the field are classified lazily — no storage migration, no data loss.
- **Stable row identity**: view cards get `rowId` = `manual:<uid>` or `collected:<dedupeKey>`. Every button/select dispatches through `findRow(rowId)` against the freshly built view model, replacing the old shared-`dedupeKey` lookups that could hit the wrong card.
- **Deduplication at both planes**: collected rows from multiple sources collapse by canonical URL/dedupe key; duplicate manual entries merge on save (update in place, preserving id/status/createdAt) and in the read view (richest record wins, distinct notes joined); a manual entry matching a collected row folds into one card while keeping its manual identity.
- **Reset semantics corrected**: Reset on a collected card deletes only matching overlay records. A folded manual entry and its user content are structurally preserved.
- **No stale whole-table writes**: `commitChange` re-reads the freshest disk array per write, applies one upsert/delete, and updates the in-memory array and raw snapshot only after a successful setItem. A window `storage` listener re-reads (never trusts the event payload), ignores unreadable values, and re-renders only on the postings tab.
- **Edit retry fixed**: `saveManual` persists before clearing `editingId`; on quota failure the modal, inputs and edit identity stay intact, so retrying updates the same record — no duplicate, no status reset.

### History guard scope (`js/history.js`, P1)
- The timeline date-order guard now runs only when the application date actually changed (`dateChanged` computed first). Editing role/JD/link on records carrying legacy out-of-order stage dates saves normally; changing the date later than a subsequent stage/outcome is still rejected with the same message and the first-event sync still follows a valid edit.

### Stage-library order merge (`js/storage.js`, P1)
- `mergeWithBaseline` gained an order-reconciliation pass after its existing content merge: content and ordering are now merged separately. A local-only reorder (stage Up/Down) reorders the merged content by the local id sequence, including local additions at their positions; a disk-only reorder keeps disk order; when both tabs reordered the common ids differently, disk order is retained and the diverging ids are reported through the existing `conflicts` channel. All content-merge rules (deletions, unedited rows, same-id disk-wins) are unchanged.

## Files touched
- `js/postings.js`, `js/history.js`, `js/storage.js`
- Docs: this entry, `state.md`, `lesson.md` (L020, L021)
- No new dependencies; localStorage keys and public exports unchanged.

## Verification
- `node --check` passes on all modules; HTML tag balance OK; changed modules serve 200 with correct MIME.
- New stub-DOM smoke (`tmp/app-smoke-r9.mjs`, 6 sections): cross-tab postings writes coexist; duplicate manuals collapse with unique resolvable rowIds; Reset strips overlay only while manual records survive; failed-edit retry keeps the same id/status with no duplicate; unchanged-date edits pass on disordered history while future-date edits still block; stage reorder survives concurrent save and dual reorder reports conflicts.
- Round-8 smoke updated to the `manual:`/`collected:` rowId contract (its old dedupeKey-as-id assumptions were the pre-fix behavior) and passes; rounds 5–7 remain green — no regressions in storage, history, summary.
- flux-fix Phase B: 6/6 location_hit + pattern_eliminated; internal report schema-valid; upstream review report writeback limited to `status`/`fix_summary`/`fix_diff` and re-rendered.

## Follow-ups
- Push requires explicit confirmation; three local commits are now ahead of origin.
- A user-visible conflict prompt could consume the postings/storage `conflicts` channels if same-id concurrent edits become common.
