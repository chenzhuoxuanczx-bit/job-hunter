# Build Log 009 — Round-3 remediation: Sankey crash, write rollbacks, focus, system stages

- Date: 2026-11-16
- Type: fix / P0 crash + robustness + a11y + domain invariant
- Phase: 2–3 (review-driven, flux-fix with two parallel sub-agents)

## What changed

### demo06 — five issues
- **P0 Sankey crash**: `buildSankeyModel()` called an undefined `col()`; renamed to the existing `colOf()`. Verified at runtime in a stubbed Node sandbox — model now returns 11 nodes / 16 links with finite columns.
- **Create & log consistency**: when record persistence fails after the new stage was saved, the stage is now removed from the in-memory library and re-persisted (compensating rollback) alongside the event pop — no orphan stage.
- **Duplicate application on retry**: `newId` hoisted out of the add branch; a failed `saveRecords()` now filters the just-inserted record and clears its open/focus state, guarded so the edit branch and success path are untouched.
- **Stage manager focus**: opening the modal moves focus to its first enabled control; `closeModal` restores focus to the invoking button (with Add-record fallback); the Tab trap now skips disabled controls.
- **System stage protection**: `s-applied` and `s-offer` render with disabled delete buttons (explanatory title) and have a click-handler guard, so the hardcoded references in record creation and Offer semantics can never dangle.

### demo05 — one issue
- New-record submit failure now rolls back the inserted record by `newId` (plus open/focus cleanup) while keeping the dialog open; retries no longer accumulate duplicates. The guard leaves the edit branch behavior unchanged.

## Why
Round 3 caught one shipping crash (the Sankey view was unreachable on the seed data), two partial-failure consistency holes from the earlier error-handling work, a focus-management gap in the second modal, and a missing domain invariant around system stages.

## Files
- `demos/05-application-history.html`, `demos/06-stage-timeline-sankey.html`

## Verification
- HTML tag-balance parser and `node --check` on extracted inline scripts: both files pass.
- Runtime smoke test: full IIFE boots under Node DOM stubs and `buildSankeyModel()` executes successfully (pre-fix threw ReferenceError).
- grep assertions: no bare `col(` inside the Sankey model; system-stage delete protection present in both render and handler paths.
- flux-fix semantic recheck 6/6 fixed + passed; review report now 17/17 fixed across all rounds, with only `status`/`fix_summary`/`fix_diff` written per target entry and byte-level assertions proving all other fields/entries unchanged.

## Follow-ups
- Apply the multi-key rollback and system-invariant patterns when the collector introduces more storage keys.
- Add render-entry smoke tests to the real app shell so undefined-symbol crashes are caught before review.
