# state.md — Job Hunter Project State

> Single source of truth for progress. Updated at every stage transition. Full history in `build-log/`; mistakes in `lesson.md`.

## 1. Vision & deliverable
A personal job-application workbench shipped as **one live static page on GitHub Pages**, with five tabs:
1. Summary (dashboard)
2. New Job Postings
3. Application History
4. Resume Modification
5. Company Report Generator

Build order = order above. One component at a time; each must meet the Definition of Done in `AGENTS.md` before the next starts.

## 2. Current stage
**Phases 1–5 functionally complete — all five tabs built and smoke-verified; the Company Report work is committed locally pending push.** Shared `llm-client.js` now backs both LLM tabs (D031). Remaining work: the Mon/Fri GitHub Actions postings collector (Phase 2 backlog, pending keyed-source decisions) and Phase 6 polish (mobile pass, README). Next: user confirms push; then Phase 6 or the Actions collector.

## 3. Checklist

### Phase 0 — Foundation
- [x] Create workspace structure (`AGENTS.md`, `state.md`, `lesson.md`, `build-log/`)
- [x] Produce 3 design-direction demos in `demos/`
- [x] User selects an aesthetic (or a hybrid) → hybrid demo 04
- [x] Connect GitHub (OAuth device flow via `gh`) and create the remote repo — `chenzhuoxuanczx-bit/job-hunter`, public, `main` pushed
- [x] Scaffold the real app shell and confirm GitHub Pages deploy path — `index.html` exists and Pages is live on `main` (`build-log/013`)

### Phase 1 — App shell + Summary
- [x] Layout, responsive nav, tab routing, shared design tokens from chosen demo
- [x] Storage module (`localStorage` wrapper, JSON export/import) — `js/storage.js`
- [x] Summary: animated stat counters, weekly activity chart, recent applications feed, empty states, ported Sankey funnel

### Phase 2 — New Job Postings
- [x] Source research and collection design — `research/job-posting-data-sources.md` (D013–D015)
- [ ] GitHub Actions Mon/Fri collector: per-source modules, normalize/dedupe, `data/postings.json`, run log, secrets
- [ ] Pilot checks: MCF ToU read, Jooble/Adzuna runner verification, JSearch SG depth, employer→ATS mapping
- [x] Add/paste a posting; capture role, company, link, source, notes — posting modal in `js/postings.js`
- [x] Listing with status defaulting to "new"; edit/delete — triage new/reviewing/archived, text/source/status filters, collected+local merge (D024, `build-log/019`)
- [x] "Tailor my resume" handoff — JD staged in `job-hunter:resume-handoff:demo:v1` and routes to tab 4 (consumption built with Phase 4)

### Phase 3 — Application History (pulled forward as standalone demo 05)
- [x] Demo: sheet-like record table (Date, Company, Role, Status, Link), row-expand JD + editable remark, add/edit/delete, synthesized seed, `localStorage` persistence (`demos/05-application-history.html`)
- [x] Replace single status with `stageHistory[]` event model + stage-update UX; expose transition aggregation for the Summary Sankey (D011) — delivered in `demos/06-stage-timeline-sankey.html` with editable stage library (D012)
- [x] Integrate stage model into real app shell — `js/history.js` timelines/outcomes on the shared store; Sankey stays on Summary over the same records, no duplicate diagram (`build-log/015`)
- [x] Integration into real app shell with shared storage module and common schema — history reads/writes exclusively through `js/storage.js`
- [x] Status workflow — superseded by the D011 stage-event model: Applied → library stages → Offer, with rejected/withdrawn terminal outcomes and clear-outcome reversal
- [x] Filterable table/timeline with dates and search — text search, stage dropdown, outcome filter, sortable Date/Company/Role headers (D018)

### Phase 4 — Resume Modification
- [x] Base resume storage and editor — four containers (template/background/JD/optional prompt) with localStorage persistence and .docx ingestion via vendored mammoth (`js/resume.js`, `build-log/021`)
- [x] Per-job tailored version with Markdown output, copy and print-to-PDF; browser-direct Anthropic/OpenAI-compatible LLM calls with local-only API key, abort control, handoff from Postings; native .docx export deferred

### Phase 5 — Company Report Generator
- [x] Company profile template and report generation/export — three-section report (profile / hiring profile / Glassdoor summary) with Concise/Standard/Detailed intensity selector, shared llm-client, Markdown copy + print-to-PDF (`js/company.js`, `build-log/024`)

### Phase 6 — Deploy & polish
- [x] GitHub Pages live — `https://chenzhuoxuanczx-bit.github.io/job-hunter/`, source `main` `/`, HTTPS enforced, first build verified 2026-11-23
- [ ] Mobile pass, README, final cross-component check

## 4. Key decisions
| ID | Date | Decision | Status |
|----|------|----------|--------|
| D001 | 2026-11-16 | Static site, GitHub Pages, no backend | Accepted (user requirement) |
| D002 | 2026-11-16 | Agent manual named `AGENTS.md` (tool-recognized standard; user called it "Agent.md") | Accepted |
| D003 | 2026-11-16 | Design demos built as dependency-free standalone HTML (system fonts, inline CSS/JS) | Accepted |
| D004 | 2026-11-16 | All user data in browser `localStorage`; JSON export/import planned for backup | Accepted |
| D005 | 2026-11-16 | **Hybrid**: Editorial Warm palette (cream/paper, terracotta, forest, serif numerals) + Neo-Brutalist mechanics (hard ink borders, offset shadows, springy pop-ins, marquee, press effects) — `demos/04-hybrid-editorial-brutalist.html` | Accepted |
| D006 | 2026-11-23 | Resume Modification **must make an LLM call** (user decision). Inputs kept in gitignored `user-files/`: `zx_resume_template.docx` (format template), `Chen_Zhuoxuan_resume_v9.docx` (reference "good resume"), `zhuoxuan_bg.md` (personal background). Static-site constraint means the LLM call will run client-side with a user-supplied API key stored locally, or via a GitHub Action secret — decided at tab-4 build. Tailoring rules/workflow deferred until the current unfinished task completes; "Tailor my resume" button on New Job Postings routes into tab 4 | Accepted, build deferred |
| D007 | 2026-11-16 | GitHub auth via headless `gh` OAuth device flow (scopes: `repo read:org workflow`), account `chenzhuoxuanczx-bit` | Accepted |
| D008 | 2026-11-16 | Remote repo named `job-hunter`, public (required for free GitHub Pages); default branch `main` | Accepted |
| D009 | 2026-11-16 | Build order adjusted by user: Application History demo built before Summary; standalone demo with synthesized rows, integrated version deferred to Phase 3 | Accepted |
| D010 | 2026-11-16 | Application History v1 models two statuses only (Applied/Rejected); Interview/Offer etc. revisited at integration | Superseded by D011 |
| D011 | 2026-11-16 | Single `status` field replaced by append-only `stageHistory[]` (stable stage IDs + date per event; Rejected/Withdrawn as terminal outcomes with `fromStageId`); customizable via editable global stage library (mechanism A, user-selected); hand-rolled zero-dependency SVG Sankey derived from the same History dataset; localStorage v1→v2 auto-migration. Demo 06 delivered | Accepted — demo built |
| D012 | 2026-11-16 | Stage library stored separately from records under its own settings key; events reference stage IDs, not names, so rename/reorder never breaks history or Sankey aggregation | Accepted |
| D013 | 2026-11-16 | Mon/Fri refresh implemented as scheduled GitHub Actions (`cron '17 0 * * 1,5'`, UTC; 08:17 SGT) collecting to `data/postings.json` and committing on diff — static site has no server-side timer | Accepted |
| D014 | 2026-11-16 | API-first collection policy; no automated scraping of LinkedIn/Indeed/Glassdoor/JobStreet (no public read API, ToS bans, datacenter blocking + litigation history); mainstream coverage reached via MCF, employer ATS feeds, optional JSearch wrapper or email-alert ingestion | Accepted |
| D015 | 2026-11-16 | Source tiers — Tier 1 keyless: MyCareersFuture, Greenhouse, Lever, Jobicy, Himalayas; Tier 2 keyed free: Adzuna sg (personal-use only), Jooble sg (100/day); Ashby/SmartRecruiters/Workday conditional per employer; full evidence in `research/job-posting-data-sources.md` | Accepted, pilot checks pending |
| D016 | 2026-11-20 | Reusable repo-level `job-posting-search` skill: discover via web search, verify only through licensed public APIs/feeds, two-tier trust output (verified vs labeled unverifiable), bundled stdlib scripts; no authenticated/challenge-bypassing scraping ever | Accepted |
| D017 | 2026-11-23 | App uses native ES modules (`<script type="module">`, no bundler/build step) — static-deployable on GitHub Pages; implication: must be served over HTTP(S), `file://` double-click unsupported | Accepted |
| D018 | 2026-11-27 | Application History ships empty-start: applications key bumped to v3, v2/v1 migration keeps real records but drops `r-seed-*` demo data, fresh users get no synthesized applications (stage library still seeds). History filtering = text search + current-stage dropdown + outcome filter, with sortable columns | Accepted |
| D019 | 2026-11-27 | Offer (`s-offer`, no outcome) is a terminal state alongside rejected/withdrawn: no stage can be appended after it in render or write paths; reopening requires explicitly removing the Offer event | Accepted |
| D020 | 2026-11-27 | Multi-tab storage policy: pre-save disk-snapshot comparison + id-based merge, native `storage` event adoption, and a `job-hunter:external-change` re-render event; same-id concurrent edits remain last-write-wins (accepted edge, conflict prompt deferred) | Accepted |
| D021 | 2026-11-27 | Modal dialogs do not close on backdrop click (explicit close only: ✕ / Cancel / Done / Escape) and suppress the global `.hard` press/hover translate so the popup never shakes | Accepted |
| D022 | 2026-12-01 | Cross-tab persistence uses baseline three-way merge: each save applies only this tab's added/updated/deleted changeset onto the latest disk array; same-id dual edits resolve disk-wins with a `conflicts` event; storage events are verified against current disk, and denied storage degrades to memory-only mode | Accepted |
| D023 | 2026-12-01 | Application date invariant: the Applied event date must be on or before every later stage event and the outcome date; the edit form blocks violations and names the blocking date | Accepted |
| D024 | 2026-12-03 | Postings use a two-plane model: read-only collected feed (`data/postings.json`, future Actions-owned) merged at runtime with localStorage manual entries and status/note overlays; join keys are canonical URL and normalized company|title|city; triage statuses are new/reviewing/archived with archived hidden by default | Accepted |
| D025 | 2026-12-03 | An empty `data/postings.json` contract (`{schemaVersion, collectedAt, runLog, postings:[]}`) is committed with the UI; the Mon/Fri collector is the only writer and a missing/404 feed is treated as a quiet empty state | Accepted |
| D026 | 2026-12-03 | Postings local records are explicitly typed `manual` (user-owned, explicit delete only) or `overlay` (triage status/notes for a collected row); cards use stable `manual:uid` / `collected:key` rowIds, dedupe by canonical URL/normalized key, and every write re-reads disk before applying a single-record change | Accepted |
| D027 | 2026-12-03 | Multi-tab merge reconciles content and array order separately: local-only reorder wins, disk-only reorder stands, divergent dual reorders keep disk order and report ids via the conflicts channel | Accepted |
| D028 | 2026-12-03 | Resume tab runs browser-direct LLM calls (no backend): settings (provider/base URL/model/key) in localStorage, vendored mammoth 1.8.0 (BSD-2-Clause, in `vendor/`) for in-browser .docx parsing, Markdown output with print-to-PDF; model output is entity-escaped before any secondary render | Accepted |
| D029 | 2026-12-03 | On a merged posting card the manual record is the sole owner of status/notes; overlays are absorbed into it on save/startup and removed in the same write. Merged cards keep the collected description as JD fallback, and empty JD+notes cannot be handed off to the Resume tab | Accepted |
| D030 | 2026-12-04 | LLM settings offer three providers — Anthropic, OpenAI-compatible, DeepSeek; DeepSeek reuses the OpenAI chat adapter with curated defaults (api.deepseek.com, deepseek-chat) and is user-overridable | Accepted |
| D031 | 2026-12-04 | LLM provider config, request adapters and escaped Markdown rendering live in shared `js/llm-client.js` used by both LLM tabs; Company Report has a fixed three-section prompt and a Concise/Standard/Detailed intensity selector, with anti-hallucination rules requiring uncertainty markers instead of invented figures | Accepted |
| D032 | 2026-12-04 | Volcengine Ark is a curated provider alongside Anthropic/OpenAI/DeepSeek: base `https://ark.cn-beijing.volces.com/api/v3` with a provider-specific `/chat/completions` path (no /v1), Bearer auth, and a user-supplied `ep-` endpoint id or model name as the model field | Accepted |
| D033 | 2026-12-04 | Round-10 review fixes: credentials are bound per provider/origin (key cleared on provider or service-origin change); overlay-fold status follows a STATUSES ordinal precedence so archived state survives migration; the Company Glassdoor section may synthesize only user-supplied material and must print an explicit unavailability note otherwise; user-controlled strings reach print windows only via DOM text properties, never HTML interpolation; DeepSeek default is deepseek-flash with read-time normalization of the retired deepseek-chat alias | Accepted |
| D034 | 2026-12-04 | Round-11 review fixes: the two LLM-tab settings entry points share one exported modal initializer so credential-origin binding is reset on every open; company report cache is a versioned record with legacy markdown strings migrated to an explicitly unverified state for display/export; Glassdoor material is bound to the company name it was entered for and gated on match; the DeepSeek legacy-model migration compares full URL.origin against the official default origin so non-default ports/protocols and custom gateways keep their configured model | Accepted |
| D035 | 2026-12-04 | Company Report section 3 gains provider-side live web search (default on, section-3-only): DeepSeek via the `deepseek_web_search` chat tool on official-origin deepseek-flash, Ark via `web_search_options`; citations return as url_citation annotations and are appended as a Markdown source list; pasted material suppresses search, unsupported providers fall back offline with a notice, empty results use a labeled general-knowledge section — no backend added, browser never calls third-party sites | Accepted |
| D036 | 2026-12-04 | Company results render as a formatted HTML document (cover header with company/region/date/provenance badges, styled sections, callouts, tables) instead of a Markdown textarea; one `reportDocumentHtml()` builder feeds both the inline view and the print/PDF window so they never diverge; the Markdown source toggle and copy button are removed by user decision, storage remains Markdown under the hood and all interpolated values are entity-escaped | Accepted |

## 5. Open questions for the user
1. Should Resume Modification and Company Report stay fully local/rule-based, or reserve hooks for an LLM API later?
2. D011 Option C (per job-family stage templates) remains a possible future layer on top of the accepted library mechanism — revisit at real-app integration if wanted.

## 6. Results log
- 2026-11-16: Workspace scaffolded; 3 demos verified as valid self-contained HTML5 (see `build-log/001`).
- 2026-11-16: Hybrid demo 04 built and validated; `gh` 2.104.0 installed locally; device-flow auth initiated (see `build-log/002`).
- 2026-11-16: GitHub auth completed (`read:org` added per L004); local branch renamed `master`→`main`; remote `chenzhuoxuanczx-bit/job-hunter` created and pushed (see `build-log/003`).
- 2026-11-16: Application History demo 05 built with 6 synthesized records, full CRUD, remark autosave and a11y-first implementation (see `build-log/004`).
- 2026-11-16: External review's 6 P1 accessibility findings fixed across demos 01–04 (keyboard nav, reduced motion, badge contrast); flux-fix recheck 6/6 passed, review report entries marked fixed (see `build-log/005`, lessons L005/L006).
- 2026-11-16: Round-2 review's 5 findings fixed (button chrome in demos 01/02, demo05 storage errors, focus retention, local date); review report now 11/11 fixed (see `build-log/006`, lessons L007/L008). D011 stage-timeline/Sankey model proposed and awaiting user input.
- 2026-11-16: D011 delivered as demo 06 — editable stage library, per-record stage timelines with terminal outcomes, v1→v2 migration, hand-rolled SVG Sankey on the same dataset; aggregation smoke-tested with flow conservation (see `build-log/007`, lesson L009).
- 2026-11-16: Job-source research completed via 3 parallel deep-research agents + live endpoint probes; 7-source shortlist and Mon/Fri Actions architecture documented, D013–D015 accepted (see `research/job-posting-data-sources.md`, `build-log/008`).
- 2026-11-16: Round-3 review's 6 findings fixed (Sankey undefined-symbol P0, two storage rollback holes, stage-modal focus, system-stage protection); runtime smoke-verified, review report now 17/17 fixed (see `build-log/009`, lessons L010/L011).
- 2026-11-20: Reusable `job-posting-search` skill delivered with 8 live-verified source adapters, URL liveness classifier and two-tier normalized output (see `build-log/010`, decision D016).
- 2026-11-23: Visual progress-report convention (ASCII bars + fixed emoji set, fact-grounded) added to AGENTS.md §2 (see `build-log/011`). Resume Modification restarted: sample `demos/background.md` created, demo 07 build interrupted/pending.
- 2026-11-23: D006 resolved — Resume Modification will be LLM-based; user's template, reference resume and background stored in gitignored `user-files/` (PII kept out of public repo); tailoring rules deferred until current task is done (see `build-log/012`). Fictional sample `demos/background.md` removed after real background arrived.
- 2026-11-23: Phase 1 delivered — app shell + Summary tab via ES modules (`index.html`, `js/`, `styles/`); runtime smoke proves funnel conservation 6+2=8 and all widgets render; HTTP/module MIME verified through proxy (see `build-log/013`, D017).
- 2026-11-23: Review round 4 — 7/7 open findings fixed and double-green rechecked via flux-fix (Sankey column/Comparator/XSS, import atomic rollback, withdrawn metric classification ×2, font variable); regression smoke covers stats, XSS escaping, funnel conservation and rollback (see `build-log/014`, lessons L012–L014).
- 2026-11-23: Pushed `c3880cc` + `83f3442` to `origin/main` under explicit user confirmation; GitHub Pages enabled (legacy branch build, `main` `/`), first build `built`; live URL verified — HTML/JS/CSS all 200 with correct MIME.
- 2026-11-27: Phase 3 delivered locally — Application History tab (`js/history.js`) with full CRUD, stage timelines, outcomes, stage manager, filters and sorting; v3 empty-start storage with demo-seed-stripping migration; 9-section runtime smoke passes and caught one filter-classification defect (L015); HTTP/MIME and HTML balance verified (see `build-log/015`, D018). Not yet pushed.
- 2026-11-27: Phase 3 pushed (`bfe5452`) and Pages rebuilt `built`; live Application History verified 200. Same-day review round 6: 7/7 findings fixed and double-green rechecked via flux-fix (XSS, Offer terminal D019, date sync L016, cross-tab merge D020/L017, import validation + rollback, complexity, sink whitelist), plus modal UX tweaks (D021); 9-section r6 smoke + r5 regression pass, r4 retired as pre-D018 (see `build-log/016`, `build-log/017`).
- 2026-12-01: Review round 7 — 6/6 findings fixed and double-green rechecked (storage-disabled degradation, baseline three-way merge D022/L018, stale storage-event immunity, rollback honesty, date-order invariant D023, normalizeImport lint split); r7 7-section smoke passes and r5/r6 regression suites stay green (r6 updated to the disk-authoritative event contract) (see `build-log/018`).
- 2026-12-03: Phase 2 UI plane delivered — New Job Postings tab (`js/postings.js`) merging the collected feed with localStorage overlays/manual entries, triage statuses, filters, add/edit/delete and resume-handoff routing; empty `data/postings.json` contract committed; r8 10-section smoke passes and r5–r7 stay green (see `build-log/019`, D024–D025, L019). The Mon/Fri Actions collector remains the open Phase 2 backlog, pending API-key decisions.
- 2026-12-03: Review round 8 — 6/6 findings fixed and double-green rechecked (postings cross-tab writes, dedupe/stable rowId, overlay-only Reset, edit-retry identity; history date-guard scope; stage order reconciliation D026–D027/L020–L021); r9 6-section smoke passes and r5–r8 stay green after updating r8 to the rowId contract (see `build-log/020`).
- 2026-12-03: Phase 4 delivered — Resume Modification tab (`js/resume.js`) with four persisted containers, vendored mammoth .docx parsing, Anthropic/OpenAI-compatible browser-direct calls, abort, handoff consumption and escaped Markdown print; r10 11-section smoke passes and r5–r9 stay green (see `build-log/021`, D028, L022).
- 2026-12-03: Review round 9 — 6/6 findings fixed and double-green rechecked (manual/overlay status ownership D029, collected JD fallback, empty-handoff guard, background ingestion element, mammoth missing-guard, adjacency-preserving stage merge) plus one unreported finder-predicate identity fix (L023); r10b 6-section smoke passes and r5–r10 stay green (see `build-log/022`).
- 2026-12-04: DeepSeek added as a curated LLM provider reusing the OpenAI-compatible adapter; r11 4-section smoke covers defaults, request contract and /v1 normalization, r10 stays green (see `build-log/023`, D030).
- 2026-12-04: Phase 5 delivered — Company Report tab (`js/company.js`) with intensity selector and the fixed three-section prompt; LLM plumbing extracted to shared `js/llm-client.js` with resume.js refactored onto it; r12 10-section smoke passes and r5–r11 stay green (see `build-log/024`, D031).
- 2026-12-04: Volcengine Ark provider added with a dedicated /api/v3 chat path and endpoint-id model field (D032); r13 5-section smoke covers the Ark contract and all other provider regressions.
- 2026-12-04: Review round 10 closed — six open findings fixed via flux-fix (print-title XSS, archive-erasing migration/fold, cross-provider key reuse, sourceless Glassdoor section, company settings repopulation, retired DeepSeek model); r14 7-group smoke added, r5–r14 green, r4 pre-existing stale-harness failure confirmed unrelated (see `build-log/026`, D033, L024–L025).
- 2026-12-04: Review round 11 closed — four open findings fixed via flux-fix (shared settings initializer origin sync, legacy report unverified marking, Glassdoor material/company binding, exact-origin DeepSeek migration); report cache upgraded to a versioned record; r15 4-group smoke added, r5–r15 green (see `build-log/027`, D034, L026).
- 2026-12-04: Live web search shipped for Company Report section 3 — DeepSeek/Ark server-side tools with cited sources, default-on toggle, material precedence and offline fallback (D035); r16 7-group smoke added, r5–r16 green (see `build-log/028`).
- 2026-12-04: Company report switched from a Markdown textarea to a formatted HTML document with cover/badges/callouts/tables and screen-to-PDF parity; mdToHtml gained blockquote and table support (D036); r17 5-group smoke added, r5–r17 green (see `build-log/029`).
