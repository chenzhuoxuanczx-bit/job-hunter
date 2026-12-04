# Build Log 026 — Review round 10 fixes (6 defects)

- Type: fix
- Phase: cross-cutting (Company Report, New Job Postings, shared LLM layer)
- Driver: `artifacts/review/review_report.json` six open `code` findings, repaired through the flux-fix scenario-2 flow (four parallel repair units, semantic recheck, report writeback).

## What changed

1. **Print-window XSS via company name (`js/company.js`)** — the print handler interpolated the editable `#companyName` straight into a `document.write` `<title>`. It now writes a static empty `<title></title>` and, after `document.close()`, assigns `win.document.title` as a DOM property (text serialization, no HTML parsing). The body still renders through the escape-first `mdToHtml` (L022).
2. **Migration erased archived state (`js/postings.js`)** — both overlay-fold sites (startup `normalizeManualOverlays()` and `saveManual()`) replaced the "copy overlay status only while the manual record is `new`" rule with a `STATUSES` ordinal-precedence rule: the overlay status is adopted only when its new → reviewing → archived ordinal is higher than the manual record's. A reviewing manual folded with an archived overlay now stays archived when the overlay is deleted; an already-archived manual record is never downgraded. Migration comment rewritten to match.
3. **Provider-switched settings reused the previous provider's API key (`js/resume.js`)** — the shared settings modal now clears `#llmApiKey` on every provider change, and a new `#llmBaseUrl` input listener clears it whenever the parsed service origin differs from the origin confirmed when the modal opened (unparseable URLs are conservatively ignored). Reopening without edits keeps the saved key; validation still requires re-entry before submit.
4. **Glassdoor section had no review data as input (`js/company.js`, `index.html`)** — added an optional `#companyGlassdoor` textarea (persisted like the other inputs). `buildUserPrompt()` includes the material only when non-empty; SYSTEM_PROMPT section 3 now permits synthesis solely from supplied material, mandates the literal "Glassdoor data unavailable — no review material was provided." note when empty (never passing model priors off as reviews), and requires source/date citations when material exists.
5. **Company settings modal never repopulated saved config (`js/company.js`)** — a local `openSettingsModal()` now reads `loadLlmSettings()`, fills all four shared fields, clears the form-error state and moves focus; both the toolbar button and the unconfigured-generate branch call it.
6. **Retired DeepSeek default model (`js/llm-client.js`)** — `PROVIDER_DEFAULTS.deepseek.model` is now `deepseek-flash` (`deepseek-chat` retired 2026-07-24). `loadLlmSettings()` runs a pure read-time `normalizeLegacyDeepSeekModel()` so already-saved configs stop sending the retired alias without a write; the next explicit settings save persists it.

## Files touched
- `js/company.js`, `index.html`, `js/postings.js`, `js/resume.js`, `js/llm-client.js`
- Docs: this entry, `state.md` (D033), `lesson.md` (L024, L025)
- No dependency or storage-shape changes; the new `glassdoor` input key is merge-safe via the existing `safeParse` fallback.

## Test expectation updates (declared per fix rules)
- `tmp/app-smoke-r11.mjs` and `tmp/app-smoke-r13.mjs` previously asserted the intentionally retired `deepseek-chat` default; both now assert `deepseek-flash` with unchanged assertion strength. No test was deleted, skipped or weakened.

## Verification
- `node --check` clean on all four modules; HTML tag balance intact.
- New `tmp/app-smoke-r14.mjs` (7 groups, all green): DeepSeek default + read-time legacy normalization without storage writes; provider/origin key clearing with invalid-URL no-op; company modal repopulation; Glassdoor material gate in both prompt directions; print title text-only assignment with a hostile company-name payload; migration precedence in three status combinations; save-time fold preserving archived.
- Full regression: r5–r14 all PASS. r4 fails identically on the pre-change commit (stale Summary seed-stats harness, pre-existing and unrelated to these files).
- flux-fix semantic recheck: 6/6 double-green (location hit + pattern eliminated); upstream review report writeback limited to `status` / `fix_summary` / `fix_diff` on the six unique ids, Markdown re-rendered by the skill renderer.

## Follow-ups
- None blocking. Historical `state.md` D030 and `build-log/023` keep the old `deepseek-chat` name deliberately as an auditable record.
