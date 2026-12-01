# Build Log 018 — Review round 7: six defect fixes on storage concurrency and validation

- Type: fix
- Phase: 3 (continued hardening of storage + history)
- Workflow: flux-fix scenario 2, three parallel sub-agents (storage / main / history) → semantic recheck → report writeback

## What changed
All six open findings fixed; 6/6 double-green. The storage module's cross-tab model was reworked from append-only merging to baseline three-way merging.

### Storage access hardening (`js/storage.js`, P0)
- Every `localStorage` read now goes through `safeGetItem()`, which flips a `storageAvailable` flag and returns `null` on denial. Module-top-level `knownRaw` initialization can no longer abort module evaluation when storage is disabled: the app boots in memory-only mode, cross-tab sync short-circuits, and saves keep returning `false` through the existing alert path.

### Baseline three-way merge (`js/storage.js`, P0)
- The old pre-save merge only appended ids missing locally, so an unedited stale record overwrote another tab's edit, and a record deleted elsewhere was resurrected.
- Each key now carries a `baseline` array (last-synced disk state). On save, the tab's local changeset (added / updated / deleted relative to baseline) is computed and applied onto the **latest disk array**: unedited entries keep their disk value verbatim, local deletions stick, foreign additions stay untouched. Same-id edits on both sides resolve disk-wins and the id is reported in the `external-change` event's `detail.conflicts` for a future user-facing conflict prompt.
- Failed writes return `false` without moving the baseline or in-memory state.

### Storage-event ordering (`js/storage.js`, P1)
- The `storage` listener no longer trusts `event.newValue`. It re-reads the current persisted value and ignores the event when that value equals the tab's `knownRaw` — making self-writes and stale queued events idempotent. Null (deleted key) and unreadable payloads are ignored so memory is never clobbered; adoption updates baseline, raw snapshot, memory, then dispatches the re-render event.

### Import rollback honesty (`js/main.js`, P0)
- The post-render rollback message now branches on `replaceSnapshot()`'s boolean: true → "fully restored"; false → an explicit warning that only this page's memory was restored, the disk rollback write failed (typically quota), the unrenderable import may still be persisted, and the user must free storage and re-import before refreshing.

### Timeline date invariant (`js/history.js`, P1)
- Editing an application date now validates against the earliest later stage-event date and the outcome date before any write. A conflicting date keeps the dialog open with the input intact and names the blocking date; the Applied-event sync only runs after the check passes. Same-day edits remain allowed.

### Lint (`js/storage.js`, P2)
- `normalizeImport` decomposed into `normalizeRecord` / `normalizeEvent` / `validateOutcome` / `normalizeStages`; cyclomatic complexity back under threshold with identical validation and error text.

## Files touched
- `js/storage.js`, `js/main.js`, `js/history.js`
- Docs: this entry, `state.md`, `lesson.md` (L018)
- No new dependencies; public exports and save/import boolean/throw contracts unchanged. The `external-change` event gained an optional `conflicts` array (additive; main.js ignores it safely).

## Verification
- `node --check` passes on all modules.
- New stub-DOM smoke (`tmp/app-smoke-r7.mjs`, 7 sections): storage-denied boot with `saveRecords === false`; A-edits-X/B-adds-Y merge keeps both with A's X; A-deletes-X/B-saves-Z never resurrects X; same-id conflict resolves disk-wins and emits the conflict id; stale storage event ignored while fresh events adopt and bad payloads isolate; date-order guard rejects a future date (message names 2026-11-10) and allows same-day; `replaceSnapshot` returns false and leaves disk untouched on quota.
- Round-6 smoke updated to the new event contract (disk is authoritative, payload is not) and passes; round-5 smoke unchanged and passes.
- flux-fix Phase B: 6/6 location_hit + pattern_eliminated; internal report schema-valid; upstream review report writeback limited to `status`/`fix_summary`/`fix_diff` and re-rendered.

## Follow-ups
- Push requires explicit confirmation.
- A user-visible conflict modal consuming `detail.conflicts` is the natural next step if same-id concurrent edits happen in practice (D020 already records last-write-wins as the accepted edge).
