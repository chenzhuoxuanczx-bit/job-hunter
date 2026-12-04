# Build Log 028 — Live web search for Company Report section 3

- Type: feature
- Phase: 5 Company Report + shared LLM layer
- Driver: user feedback that section 3 should fetch Glassdoor/employer-review information itself instead of only accepting pasted material. Confirmed against current provider docs (2026-12): DeepSeek and Ark both offer server-side web search on their OpenAI-compatible chat endpoints, so the no-backend, browser-direct architecture is preserved.

## Design decisions (user-confirmed)
- Providers: both DeepSeek and Ark, each with its native tool contract.
- Scope: section 3 only; sections 1–2 keep the knowledge-based, approx./as-of hedged contract.
- Default: live search ON; persisted per browser in the company inputs.
- Fallback: when search returns nothing usable, the model gives a clearly-labeled general-background section instead of a bare "unavailable" note; pasted material always takes precedence and suppresses search.

## What changed
- `js/llm-client.js`:
  - New exported `webSearchMode(settings)`: returns `'deepseek-tool'` only for `deepseek-flash` on the exact official DeepSeek origin (same full-origin rule as L026), `'ark-options'` for Ark, otherwise `null`.
  - `callLlm(..., options)` gains an options arg; `callOpenAi` adds `tools: [{type:'deepseek_web_search'}]` (DeepSeek) or `web_search_options: {}` (Ark) only when `options.webSearch` is set and the provider is capable. Resume tab calls pass no options, so they are byte-identical on the wire.
  - New `extractSources()` defensively reads `message.annotations` url_citation blocks (both Ark's nested `url_citation:{title,url}` and flatter shapes), dedupes by URL, and appends a "**Sources (live web search):**" Markdown list to the answer.
- `js/company.js`:
  - Static SYSTEM_PROMPT split into sections 1–2 constant plus three section-3 modes via `buildSystemPrompt(webMode, materialReady)`: material-only, live-search (section-3-only search directive, citation requirement, labeled general-background fallback), or offline (the existing "Glassdoor data unavailable" note).
  - New persisted `liveSearch` input (default `true`); `generate()` resolves mode = material present → no search, else toggle + capability; unsupported providers show an honest state notice and continue offline.
  - Versioned report record gains `webSearchUsed`.
- `index.html`: default-checked `#companyLiveSearch` checkbox under the Glassdoor textarea, with billing/scope hint; `styles/app.css`: `.check-row` inline checkbox label (first checkbox in the project).

## Honest limitations (surfaced in UI copy)
- Server-side search indexes public pages only — it cannot log into Glassdoor, so results are public rating snippets, awards, interview reviews reposted elsewhere, and Glassdoor-citing news, each with a verifiable URL.
- Per-search provider charges apply on top of tokens; Ark additionally requires the web-search component activated in the Ark console, otherwise the API returns an error that the existing error path displays verbatim.
- Citations are model/provider output and still flow through the escape-first `mdToHtml`, so a malicious citation URL/title cannot inject markup.

## Test expectation updates (declared per fix rules)
- `tmp/app-smoke-r12.mjs`: section-3 prompt assertion moved from the old material-era `glassdoor.com` phrase to the offline-mode marker actually produced for an unsupported provider.
- `tmp/app-smoke-r14.mjs`: the with-material prompt assertion updated to the new material-only wording (the unavailable marker belongs to the offline/no-material mode, which the same test still checks after clearing the material).
No assertion weakened or removed; both track the intentional three-mode prompt split.

## Verification
- `node --check` clean; HTML tag balance intact.
- New `tmp/app-smoke-r16.mjs` (7 groups, green): capability matrix (7 provider/origin/model combos); DeepSeek tool body + flat citations; Ark options body + nested citations; unsupported-provider notice and param-free request; toggle-off offline mode + persistence; material precedence suppressing search; stored preference restore.
- Full regression r5–r16 PASS (r4 remains the pre-existing stale Summary harness failure).

## Follow-ups
- User to enable Ark's web-search component in the Ark console if using the Ark path; DeepSeek works with the existing key on deepseek-flash.
