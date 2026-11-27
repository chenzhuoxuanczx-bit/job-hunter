# Build Log 015 — Application History tab integrated into the live shell

- Type: feature / Phase 3
- Phase: 3 (Application History)

## What changed
The proven demo-06 stage-timeline component became a real tab in the deployed app, rebuilt against the shared storage module instead of a private localStorage copy. Demo-only view switching (in-page History/Sankey toggle) was deliberately dropped: the Sankey already lives on Summary and reads the same records (L009), so the History tab carries no duplicate diagram.

### Storage: empty start (D018, user decision)
- Applications key moved to `job-hunter:applications:demo:v3`; new users start with **zero** applications — the eight synthesized demo records are no longer seeded.
- One-time migration from v2/v1: genuinely user-created records are preserved, anything with the `r-seed-*` prefix used by demos 05/06 is dropped; the result is written to the v3 key. Fresh installs persist an empty array.
- The default stage library (8 stages) still seeds — it is configuration, not application data.
- `seedRecords()` removed from production code.

### New `js/history.js` (ported from demo 06, store-backed)
- Sheet table: Date / Company / Role / current Stage badge / Outcome badge / Link / Edit-Delete actions; row expands to stage timeline, JD and an autosaving Remark.
- Full stage event model: add stage event, inline "Create & log" new stage with cross-key rollback, remove event (first event and outcome-carrying event locked), mark rejected/withdrawn with date, clear outcome.
- Stage-library manager: rename, reorder (Up/Down), add before Offer, delete blocked for used stages and protected system IDs (`SYSTEM_STAGE_IDS`).
- Record modal with required-field and http(s)-link validation; save failure keeps the dialog open and rolls back an unpersisted new record.
- **Net-new over demo06 — filter bar**: text search (company/role/JD/remark), current-stage dropdown built from the live stage library, outcome filter (In progress / Offer received / Rejected / Withdrawn), and a Clear-filters button; plus sortable Date/Company/Role headers with `aria-sort` and directional marks, defaulting to newest date first.
- Two empty states: no applications at all (add-record CTA) vs. filters matching nothing.
- Focus restoration after re-render, modal focus trap and Escape handling ported intact.
- Defense-in-depth on untrusted imports (L012): only `http(s)` URLs render as anchors; other schemes appear as inert text. All dynamic values pass the shared `esc()`.

### Shell wiring
- `index.html`: real History view replacing the placeholder, two modals, filter bar; "soon" tag removed from the nav item.
- `js/main.js`: `initHistory()` at bootstrap; router re-renders History on tab entry; JSON import success now refreshes both Summary and History.
- `styles/app.css`: table, toolbar/buttons, filter bar, timeline, modals, stage-manager styles ported onto the shell tokens, with 960px/560px responsive rules.

## Why
Application History is the system-of-record tab: every record, stage event and terminal outcome entered here is the single source that Summary cards and the Sankey derive from. The empty-start switch means the live workbench opens as a private tool rather than a demo, without stranding any real data created during the seeded era.

## Files touched
- New: `js/history.js`
- Changed: `js/storage.js` (v3 key, migration, seed removal), `js/main.js` (wiring), `index.html` (view + modals), `styles/app.css` (history styles)
- Docs: this entry, `state.md` (D018, Phase 3 checklist), `lesson.md` (L015)
- No new dependencies; no change to the record/stage JSON schema.

## Verification
- `node --check --input-type=module` passes for all six modules.
- New stub-DOM runtime smoke (`tmp/app-smoke-r5.mjs`, 9 sections): empty start with v3 key written as `[]`; Summary zero states; History empty state; 4-fixture render; all four outcome filters, stage filter, text search and no-match state exercised through real DOM event listeners; sort clicks covering column-switch defaults and same-header direction flips; XSS payload escaped and `javascript:` URL not rendered as an anchor; save/persist round trip; v2→v3 migration keeping a real record while dropping `r-seed-*`.
- The smoke caught one real defect before commit: the "In progress" outcome filter initially included offer-stage records, contradicting the stats/badge classification; fixed to exclude any terminal outcome **and** the Offer stage (L015).
- Separate populated-data check: Summary stats 3/1/1/1 and SVG Sankey render correctly with non-empty storage.
- HTML tag-balance parser: OK. Local HTTP server: all five changed assets return 200 with correct MIME.

## Follow-ups
- Push requires explicit confirmation; after push, verify the live Page and the one-time v3 migration in a real browser.
- Phase 2 next: New Job Postings collector/tab; its "Tailor my resume" handoff and "add to History" flow should write records through this same store.
- A future "Clear all data" action was considered but not built (user chose empty start); revisit if manual record cleanup becomes cumbersome.
