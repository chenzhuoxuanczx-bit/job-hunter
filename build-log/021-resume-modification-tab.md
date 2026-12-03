# Build Log 021 — Resume Modification tab: browser-direct LLM tailoring

- Type: feature / Phase 4
- Phase: 4 (Resume Modification)

## What changed
The fourth tab is now a working four-container LLM tailoring workbench, per the locked decisions (browser-direct transport D006; dual Anthropic/OpenAI-compatible providers; .docx via vendored mammoth; Markdown output with print-to-PDF). No backend, no build step, no secrets in the repo.

### Four containers (`index.html` + `js/resume.js`)
1. **Resume template** — .docx upload parsed in-browser via mammoth (`extractRawText`), plus .txt/.md and a paste textarea.
2. **background.md** — .md/.txt upload or paste.
3. **JD** — paste area; auto-filled by the Postings tab's handoff when present (banner with explicit Load/Dismiss — never an automatic overwrite).
4. **Optional prompt** — extra candidate instructions appended to the default system prompt.
All four inputs persist to localStorage on every keystroke, so a refresh never loses work.

### LLM settings and request layer
- Settings modal: provider dropdown (Anthropic Messages API / OpenAI-compatible), base URL, model, password-type API key. Provider switch pre-fills known base URL/model defaults; base URL is http(s)-validated and the key is stored only in `job-hunter:llm-settings:demo:v1` on this device, never included in JSON export (the export keys cover applications/stages only).
- Request adapters: Anthropic `POST /v1/messages` with `x-api-key` + `anthropic-version`, system as a top-level field; OpenAI-compatible `POST /v1/chat/completions` with Bearer auth and system as a message role. Base URLs ending in `/v1` are normalized so gateways work either way.
- Abortable generation (AbortController + Stop button), provider error messages surfaced verbatim in an aria-live status line, empty responses treated as failures.
- Default system prompt enforces truthfulness: use only facts present in the template/background, never invent employers/titles/dates/degrees/metrics, output full Markdown with no commentary.

### Output
- Result card with the Markdown in an editable textarea, Copy-to-clipboard button, and Print/Save-as-PDF through a new window. The print renderer escapes HTML first and then applies a small Markdown→HTML transform (headings, bold/italic, code, links, lists, rules) — model output containing HTML/script cannot inject into the print document.

### Dependency (D028)
- `vendor/mammoth.browser-1.8.0.min.js` (642 KB, BSD-2-Clause) vendored locally with `vendor/MAMMOTH-LICENSE` and a version-pinned filename; loaded as a plain UMD script before the module bundle so the app stays fully self-contained on GitHub Pages (no runtime CDN dependency).
- Real-bundle check: extracted 1,876 chars from the gitignored user template with zero parser messages.

### Shell wiring
- Nav "soon" tag removed; router renders the tab on entry and checks for a staged handoff; external-change re-render includes the resume view; modal follows the no-backdrop-dismiss and focus-trap conventions (D021).

## Why
This is the personal, data-sensitive half of the workflow: keys and resume content never touch a server the project controls. Keeping the LLM call in the browser means the static-site constraint survives intact while giving interactive, per-JD iteration that a GitHub Actions batch job cannot.

## Files touched
- New: `js/resume.js`, `vendor/mammoth.browser-1.8.0.min.js`, `vendor/MAMMOTH-LICENSE`
- Changed: `index.html` (view, modal, vendor script), `js/main.js` (router wiring), `styles/app.css` (resume grid/panes/banner/result)
- Docs: this entry, `state.md` (D028, Phase 4 checklist), `lesson.md` (L022)
- No changes to existing storage/postings modules; the postings handoff key contract is consumed as designed.

## Verification
- `node --check` passes on all modules; HTML tag balance OK; vendor and module serve 200 with correct MIME.
- New stub-DOM smoke (`tmp/app-smoke-r10.mjs`, 11 sections): missing-settings/template/JD guards; settings validation and provider default switching; OpenAI and Anthropic request contracts (URLs, headers, system/user bodies, /v1 normalization); provider error surfacing; print-window HTML escaping of a malicious model payload while legitimate Markdown still renders; clipboard copy; handoff load/dismiss/consume; mammoth docx ingestion; input persistence.
- Real mammoth bundle validated against the actual user .docx. Rounds 5–9 smokes all remain green.

## Follow-ups
- User must supply their own API key in the live settings modal and confirm the chosen model id with their provider.
- A `.docx` *output* path was deliberately deferred (Markdown + print-to-PDF for now); revisit if native Word export becomes necessary.
- Tailoring-rule tuning (the old Resume Chef prompt was waived by the user) can iterate on the default system prompt in `js/resume.js`.
