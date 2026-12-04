# Build Log 024 — Phase 5: Company Report Generator and shared llm-client extraction

- Type: feature / Phase 5
- Phase: 5 (Company Report Generator)

## What changed
The fifth and final build-order tab is implemented: a minimal company-research workbench producing one fixed-structure, three-section report. The LLM plumbing was also extracted into a shared module so tabs 4 and 5 use one provider/key configuration.

### Shared LLM client (`js/llm-client.js`, new)
- Moved provider defaults (Anthropic / OpenAI-compatible / DeepSeek), settings load/save, the two request adapters, the dispatch entry `callLlm()`, and the escape-first `mdToHtml()` out of `resume.js`.
- `resume.js` now imports these instead of carrying local copies; its UI behavior, storage keys and request/response handling are unchanged (r10 and r11 smokes pass verbatim against the refactor).
- One settings modal in the DOM serves both LLM tabs; the Company tab opens it in place.

### Company Report tab (`js/company.js`, `index.html`)
- Inputs: company name (required), region of interest (defaults to Singapore), optional context textarea. All persist per keystroke.
- **Intensity selector**: a single-choice segmented button group — Concise (~300 words, dense bullets) / Standard (~600 words, default) / Detailed (~1000–1200 words, explicit Singapore angle). Selection persists and drives an explicit instruction in the user prompt.
- **One Generate button** with an abortable request and an aria-live status line; unconfigured settings and missing company name are blocked before any fetch.
- Fixed report contract enforced by the system prompt — exactly three sections:
  1. Company overall profile: revenue trajectory/changes (with approximate-year and uncertainty flags), hiring trend, main business lines, Singapore presence.
  2. Hiring demographic and preferred styles: backgrounds/roles, seniority/tenure, preferred personalities and work styles, interview/culture signals.
  3. Glassdoor summary: rating sentiment, pros/cons, leadership/culture, interview experience, with an explicit "verify on glassdoor.com" caveat.
- Anti-hallucination rules in the prompt: no invented figures or ratings, "approx./as of" markers for uncertain or dated claims, narrow claims for obscure companies.
- Output renders in an editable read-only Markdown area with Copy and Print/Save-as-PDF (the print path uses the shared escaped renderer, L022); the last report persists across reloads.

### Shell wiring
- Nav "soon" tag removed; router renders the tab on entry and the external-change re-render path includes it.
- Styles add the segmented intensity control (hard-bordered group, active inverted state, focus ring) on existing tokens; responsive single-column behavior inherited.

## Why
The user requirement is a clean, concise, repeatable company brief tied to the same local-key LLM setup as resume tailoring. Fixing the three-section structure and the intensity vocabulary in the prompt keeps outputs comparable across companies while letting the user choose depth per run.

## Files touched
- New: `js/llm-client.js`, `js/company.js`
- Changed: `js/resume.js` (refactored onto the shared client, no behavior change), `js/main.js` (router), `index.html` (view + nav), `styles/app.css`
- Docs: this entry, `state.md` (D031, Phase 5 checklist)
- No new dependencies; settings/report/input storage keys are additive and local-only.

## Verification
- `node --check` passes on all modules; HTML tag balance OK; new modules serve 200 with correct MIME.
- New stub-DOM smoke (`tmp/app-smoke-r12.mjs`, 10 sections): default/switch intensity with persistence and hints; input persistence; company-name and unconfigured-settings guards; OpenAI and Anthropic request contracts including the three-section system prompt, Glassdoor caveat and intensity instruction; report render/persist; copy/print; provider-error and abort surfacing; shared `mdToHtml` escaping of hostile model markup.
- All prior suites (r5–r11, including r10b) remain green — the llm-client extraction caused no regressions.

## Follow-ups
- Live figures still depend on model knowledge; the prompt demands uncertainty markers, but a future web-search-backed collector could feed fresher KPIs if a keyed source is approved.
- Remaining: Mon/Fri postings Actions collector (Phase 2 backlog) and Phase 6 mobile pass + README.
