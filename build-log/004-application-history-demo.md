# Build Log 004 — Application History component demo

- Date: 2026-11-16
- Type: new file / feature demo
- Phase: 3 (pulled forward by user request; Phase 1/2 not yet built)

## What changed
Added `demos/05-application-history.html`, a self-contained Application History demo built on the demo-04 hybrid design system (Editorial Warm palette + Neo-Brutalist mechanics), zero dependencies.

## Why
User asked to build Application History before the remaining components: a sheet-like, live record table with synthesized rows.

## Implemented behavior
- Table columns exactly as specified: Date, Company name, Role title, Application status (Applied / Rejected), Link — plus an Actions column.
- Row click expands an inline detail panel (accordion) showing the full JD and an editable Remark textarea with autosave.
- Top-right `+ Add record` button opens an accessible modal form (date, status, company, role, link, JD) with required-field and URL validation.
- Every record has Edit (same modal, prefilled) and Delete (confirm dialog) buttons.
- Six synthesized Singapore data/analytics roles seed the first load; all CRUD and remarks persist in `localStorage` under a versioned key; a Reset demo data button restores the seed.
- Meta row shows total / Applied / Rejected counts; empty state included; table scrolls horizontally on narrow screens.

## Accessibility (built in from the start, applying the same-round review findings)
- Native `<button>` elements for all controls (nav, row disclosure, actions, modal); row toggle carries `aria-expanded`/`aria-controls`.
- Modal has `role="dialog"`/`aria-modal`, Esc/backdrop close, simple Tab focus wrap, focus returns to the invoking control.
- `:focus-visible` outlines on every interactive element; semantic table with `scope="col"` headers and `colspan` detail row.
- `prefers-reduced-motion: reduce` media query neutralizes all animation/transition motion.
- Status badges reuse the WCAG-AA foregrounds verified in build-log 003 cycle: Applied `#7a5f1c` (4.91:1), Rejected `#8f3a1d` (5.77:1).
- All user-rendered strings pass an HTML escape helper to prevent markup injection.

## Verification
- HTML tag-balance parser: `05-application-history.html OK`.
- Node is not installed in the sandbox, so JS was checked by structured review only; no command-line syntax check available.

## Follow-ups
- Real app integration (Phase 3 proper): shared storage module, common record schema with New Job Postings, status workflow beyond Applied/Rejected if needed.
- Decide whether Link should be required and whether status needs Interview/Offer states in the integrated version.
