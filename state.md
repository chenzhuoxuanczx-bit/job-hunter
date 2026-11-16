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
**Phase 0 — Foundation: design direction selection.** Workspace docs and three runnable design demos are ready; awaiting the user's aesthetic pick.

## 3. Checklist

### Phase 0 — Foundation
- [x] Create workspace structure (`AGENTS.md`, `state.md`, `lesson.md`, `build-log/`)
- [x] Produce 3 design-direction demos in `demos/`
- [ ] User selects an aesthetic (or a hybrid)
- [ ] Connect GitHub (SSH key or PAT) and create the remote repo
- [ ] Scaffold the real app shell and confirm GitHub Pages deploy path

### Phase 1 — App shell + Summary
- [ ] Layout, responsive nav, tab routing, shared design tokens from chosen demo
- [ ] Storage module (`localStorage` wrapper, JSON export/import)
- [ ] Summary: animated stat counters, weekly activity chart, recent applications feed, empty states

### Phase 2 — New Job Postings
- [ ] Add/paste a posting; capture role, company, link, source, notes
- [ ] Listing with status defaulting to "new"; edit/delete

### Phase 3 — Application History
- [ ] Status workflow (saved → applied → interview → offer / rejected)
- [ ] Filterable table/timeline with dates and search

### Phase 4 — Resume Modification
- [ ] Base resume storage and editor
- [ ] Per-job keyword gap analysis; tailored version export (Markdown/PDF print)

### Phase 5 — Company Report Generator
- [ ] Company profile template and report generation/export

### Phase 6 — Deploy & polish
- [ ] GitHub Pages live, mobile pass, README, final cross-component check

## 4. Key decisions
| ID | Date | Decision | Status |
|----|------|----------|--------|
| D001 | 2026-11-16 | Static site, GitHub Pages, no backend | Accepted (user requirement) |
| D002 | 2026-11-16 | Agent manual named `AGENTS.md` (tool-recognized standard; user called it "Agent.md") | Accepted |
| D003 | 2026-11-16 | Design demos built as dependency-free standalone HTML (system fonts, inline CSS/JS) | Accepted |
| D004 | 2026-11-16 | All user data in browser `localStorage`; JSON export/import planned for backup | Proposed — awaiting confirmation |
| D005 | — | Design direction (Aurora Glass / Editorial Warm / Neo-Brutalist / hybrid) | Pending user pick |
| D006 | — | Resume & Company features: local/rule-based only vs later LLM integration (needs API key) | Open question |

## 5. Open questions for the user
1. Which demo direction should we build on (or which elements to mix)?
2. Is `localStorage`-only storage acceptable for v1 (with JSON backup/restore)?
3. Should Resume Modification and Company Report stay fully local/rule-based, or reserve hooks for an LLM API later?
4. GitHub auth: SSH key (recommended) or Personal Access Token?

## 6. Results log
- 2026-11-16: Workspace scaffolded; 3 demos verified as valid self-contained HTML5 (see `build-log/001`).
