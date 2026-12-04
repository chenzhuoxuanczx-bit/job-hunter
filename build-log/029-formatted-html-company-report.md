# Build Log 029 — Formatted HTML Company report

- Type: feature
- Phase: 5 Company Report
- Driver: user request to replace the raw Markdown textarea with a properly formatted visual HTML report. Decisions confirmed up front: inline in the tab (not a modal), document-grade visuals (no charts), and no Markdown source toggle or copy button.

## What changed
- `index.html`: the result card's readonly textarea and "Copy markdown" button are replaced by a single `#companyReportHtml` container (`role="document"`); Print / Save as PDF is now the only export action.
- `js/company.js`:
  - New `reportDocumentHtml()` renders the whole report as one safe HTML string used by BOTH the on-page container (`innerHTML`) and the print window, so screen and PDF never diverge.
  - Cover header (`reportCoverHtml`): eyebrow label, company H1, region, generation date (new `generatedAt` field on the v2 record), and provenance badges — intensity, "Live web sources" / "Pasted review material" / "Unverified legacy report". Every interpolated value goes through `esc()` first.
  - The legacy-unverified warning is now a styled `report-callout--warning` blockquote inside the document (replacing the old markdown-prefix hack; `exportedMarkdown()` deleted), with the existing top-of-card notice retained.
  - Print window carries a dedicated `REPORT_PRINT_CSS` constant mirroring the on-page class styles, since a standalone document cannot load app.css; the safe `document.title` assignment is unchanged.
- `js/llm-client.js`: `mdToHtml()` extended (escape-first order preserved) with GFM pipe tables and `>` blockquotes; non-table pipe text without a separator row is left alone. Benefits the Resume print path too, no changes to existing headings/lists/links behavior.
- `styles/app.css`: scoped `.report-doc` document styling — paper surface, cover with forest rule, pill badges, section rules, callout/table/link styles, mobile padding adjustment. No global style changes.

## Trust and safety
- All model output still passes through the escape-first renderer; cover fields (company name, region) are user-controlled and entity-escaped before `innerHTML` assignment — r17 includes a hostile company-name payload proving no markup is parsed.
- Citation URLs from live search remain the already-escaped, `rel="noopener noreferrer"` links produced by `mdToHtml`.
- Storage contract stays Markdown-under-the-hood: the same versioned record is persisted; only rendering changed, so existing caches and the round-11 migration path keep working.

## Test expectation updates (declared per fix rules)
- `app-smoke-r12.mjs`: result assertions moved from the removed textarea/copy button to `#companyReportHtml` and the print document.
- `app-smoke-r14.mjs`: print test additionally asserts the cover header escapes the hostile company name.
- `app-smoke-r15.mjs`: legacy/verified checks rewritten from clipboard exports to on-page callout + print-document parity; adds `generatedAt`/`intensity` metadata assertions.
- `app-smoke-r16.mjs`: citation assertions moved to the rendered HTML container.
No assertion weakened; each tracks the intentional removal of the Markdown source surface.

## Verification
- `node --check` clean; HTML tag balance intact.
- New `app-smoke-r17.mjs` (5 groups, green): blockquote/table rendering and non-table pipe protection; cover/meta/date/badges; cover XSS escaping; legacy callout with page/print parity; provenance badge switching.
- Full regression r5–r17 PASS (r4 remains the pre-existing stale Summary harness failure).

## Follow-ups
- None. Charts/KPI cards were explicitly deferred: they would require a structured-output prompt change and remain a possible later enhancement.
