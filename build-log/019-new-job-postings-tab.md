# Build Log 019 — New Job Postings tab: two-plane feed, triage and resume handoff

- Type: feature / Phase 2 (UI plane; the scheduled collector remains a separate unit)
- Phase: 2 (New Job Postings)

## What changed
The placeholder tab became a working triage surface. No server, no secrets: the UI merges a read-only collected feed with a local overlay store.

### Two-plane data model (D024)
- **Collected plane**: `data/postings.json`, fetched at runtime (`cache: no-store`). Shape matches the normalized schema from `research/job-posting-data-sources.md` (source, source_id, title, company, location, url, posted_at, description_excerpt, dedupe_key). An empty contract file is committed now (D025); the future Mon/Fri Actions collector owns all writes to it.
- **Local plane**: `job-hunter:postings:demo:v1` in localStorage holds manual entries and per-row overlays (notes, triage status). Key `job-hunter:resume-handoff:demo:v1` stages a JD for the Resume tab.
- **Merge**: collected rows are joined to overlays/manual entries by canonical URL (hash stripped, trailing slash removed) and a normalized `company|title|city` key. A manual entry matching a collected posting folds into that row instead of duplicating; collected source data is never mutated or deleted from the client.

### Triage and actions (`js/postings.js`)
- Status flow `new` (default) → `reviewing` → `archived`; the default filter shows active rows only, with all/each-status and per-source filters plus text search.
- Add/Edit modal for manual postings (title/company required, http(s)-only link validation, same no-backdrop-dismiss and focus-trap conventions as the History modals).
- Collected rows expose Edit-notes/Status via overlay upsert and a Reset action that removes the overlay and returns the row to New; manual rows support full edit/delete.
- **Tailor my resume**: writes `{title, company, url, jd, createdAt}` to the handoff key and routes to `#/resume`. Tab 4 (not yet built) will consume the key on open; until then the payload waits safely in localStorage.
- Failure behavior: a 404 on the feed (collector never ran) is a quiet empty state; other fetch/network errors show a meta-row warning while local entries keep working. Storage write failures surface through the shared `#globalAlert` and never lose in-session input.
- All dynamic values pass the shared `esc()`; non-http(s) links render as inert text (L012).

### Shell wiring
- `index.html`: real postings view (filter bar, meta row, card mount) and the posting modal; nav "soon" tag removed.
- `js/main.js`: `initPostings()` at bootstrap, `loadCollected()` with re-render on arrival, router re-renders on tab entry, external-change event includes the postings view.
- `styles/app.css`: posting-card layout on existing tokens; reuses hard surface, badge, button, filter and modal classes.

## Why
Phase 2's value is triage before applications exist: collect postings, mark what is worth pursuing, and hand the interesting JD into resume tailoring without retyping. Splitting the UI plane from the collector means the tab is usable immediately and the Actions workflow can be built and tested independently when API-key decisions are made.

## Files touched
- New: `js/postings.js`, `data/postings.json`
- Changed: `index.html`, `js/main.js`, `styles/app.css`
- Docs: this entry, `state.md` (D024–D025, Phase 2 checklist), `lesson.md` (L019)
- No new runtime dependencies; no changes to the existing application/storage modules.

## Verification
- `node --check` passes on all modules; HTML tag balance OK; all assets serve 200 with correct MIME (including `application/json` for the feed).
- New stub-DOM smoke (`tmp/app-smoke-r8.mjs`, 10 sections): empty state; required-field and URL validation; XSS escaping; collected-feed merge with URL dedupe; archived overlay hidden by the default filter and revealed by "all"; text/source filters; resume handoff payload + routing; overlay reset and manual delete; 404 quiet vs 500 warned fetch handling; status enum sanity.
- Round 5/6/7 smokes all still green — no regressions in storage, history or summary.

## Follow-ups
- Build the GitHub Actions collector (checklist items still open): per-source Python modules from the research shortlist, normalize/dedupe into the same `data/postings.json` contract, `data/last-run.json`, commit-on-change; requires decisions on which keyed sources (JSearch/Adzuna/Jooble) to enable and their GitHub secrets.
- Phase 4 consumes the resume-handoff key when the Resume tab is built.
- A "send posting to Application History" action (create an application record from a posting) is a sensible later bridge between tabs 2 and 3.
