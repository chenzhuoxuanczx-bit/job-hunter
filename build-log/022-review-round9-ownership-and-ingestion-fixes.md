# Build Log 022 — Review round 9: postings ownership, JD fallback, ingestion and merge adjacency

- Type: fix
- Phase: 2 + 4 cross-cutting hardening
- Workflow: flux-fix scenario 2, three parallel sub-agents → semantic recheck → report writeback

## What changed
All six open findings fixed (6/6 double-green), plus one additional latent identity bug found and fixed in the same model.

### Postings ownership and data preservation (`js/postings.js`)
- **Manual is the sole owner of a merged card's status/notes.** `buildManualCard` no longer reads the overlay; three named pure resolvers (`resolveManualStatus/Notes/Jd`) keep the card assembly flat (cyclomatic complexity 16 → 9).
- `saveManual` now absorbs a same-identity overlay (status while the manual is still at the default, notes only when empty) and deletes that overlay in one storage write via `commitManualWithCleanup` — no half-applied state, no extra failure window. A startup `normalizeManualOverlays()` migrates already-shipped data once, tolerating a failed write without blocking the tab.
- **Collected JD survives the fold**: a manual card matching a collected group receives the group's `description_excerpt` as JD fallback (manual JD still wins), so Tailor hands over real content rather than an empty string.
- **Empty handoff blocked**: `tailorHandoff` refuses when both JD and notes are empty — no key write, no navigation, so an empty payload can never clobber the JD already on the Resume tab.
- **Additional unreported fix (L023)**: the standalone-manual branch used `overlays.find((o) => matchesIdentity(m.record, …))`, ignoring `o` and attaching the first unrelated overlay to every manual card (wrong Reset button and badge). Corrected to match the overlay's own identity; covered by a dedicated smoke assertion.

### Resume ingestion and dependency hardening (`index.html`, `js/resume.js`)
- Added the missing `#bgFileState` element — selecting a background .md/.txt had thrown before `FileReader` ever ran.
- Both ingest functions now treat status elements as optional: a missing span can no longer abort reading, textarea population or persistence.
- Startup guard when `window.mammoth` is absent, with an explicit ".docx parser unavailable" state; the docx error path stays visible and never blocks the other three containers. The vendored 1.8.0 bundle and its license were verified present in the HEAD tree (the review finding targeted an older, pre-vendor remote head).

### Stage insertion position in cross-tab merge (`js/storage.js`)
- In the local-only-reorder branch, foreign disk additions are slotted by their disk adjacency (nearest preceding placed neighbour, else next neighbour, else end-with-conflict) instead of being appended wholesale. A stage another tab inserted before Offer now stays before Offer after the merge; multiple foreign inserts keep their chain order. Pure local reorders produce byte-identical results to before.

## Files touched
- `js/postings.js`, `js/storage.js`, `js/resume.js`, `index.html`
- Docs: this entry, `state.md`, `lesson.md` (L023)
- No new dependencies; storage keys and exports unchanged.

## Verification
- `node --check` passes on all modules; HTML tag balance OK.
- New stub-DOM smoke (`tmp/app-smoke-r10b.mjs`, 6 sections): overlay→manual absorption and purge; collected JD fallback handoff; empty-handoff guard; unrelated-overlay isolation; background ingestion with and without the status element; adjacency-preserving stage merge (`s-b,s-a,s-new,s-offer`).
- Rounds 5–10 smokes all remain green — no regressions across storage, history, postings or resume.
- flux-fix Phase B: 6/6 location_hit + pattern_eliminated; internal report schema-valid; upstream review report writeback limited to `status`/`fix_summary`/`fix_diff` and re-rendered. The extra identity fix is documented here only, as it has no review entry.

## Follow-ups
- Push requires explicit confirmation; five local commits are ahead of origin.
- A user-visible conflict prompt still remains the deferred consumer of the `conflicts` event channels.
