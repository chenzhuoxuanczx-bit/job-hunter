# Build Log 025 — Volcengine Ark provider support

- Type: feature
- Phase: 4/5 shared LLM layer

## What changed
Added Volcengine Ark (火山方舟, `ark-` API keys) as a fourth curated provider in the shared LLM settings used by both the Resume Modification and Company Report tabs.

- `js/llm-client.js`:
  - New `PROVIDER_DEFAULTS.ark = { baseUrl: 'https://ark.cn-beijing.volces.com/api/v3', model: '' }` — no universal model default because Ark addresses a model by either an inference endpoint id (`ep-...`) or a model name, both user-specific.
  - New `chatPath(cfg)`: Ark resolves to `/chat/completions` (its base already includes `/api/v3`); every other OpenAI-compatible provider keeps `/v1/chat/completions`. The OpenAI adapter now calls `joinUrl(base, chatPath(cfg))`, fixing what would otherwise have been a wrong `/api/v3/v1/chat/completions` URL if an Ark base were entered manually.
  - Ark reuses the OpenAI-style Bearer auth and `{model, messages}` body unchanged; no Anthropic header is sent.
- `index.html`: new select option "Volcengine Ark (OpenAI-compatible, /api/v3)".
- `js/resume.js`: selecting Ark fills the base URL, clears the model field and sets its placeholder to `ep-xxxxxxxxxxxx or e.g. deepseek-r1-250528` so the required-model validation message makes sense when left blank.

## Why
The user's key carries the `ark-` prefix, which is neither DeepSeek nor OpenAI; without a provider-specific path the existing OpenAI-compatible adapter could not reach Ark's `/api/v3` endpoint. Treating it as a first-class option keeps setup to one dropdown selection plus pasting the endpoint/model id.

## Security note
The full secret must only be pasted into the in-app settings field (localStorage on the user's device). It is never sent to chat, committed, or included in JSON export; the same local-only guarantees as the other providers apply.

## Files touched
- `js/llm-client.js`, `js/resume.js`, `index.html`
- Docs: this entry, `state.md` (D032)
- No new dependencies; storage shape unchanged (one more allowed `provider` value).

## Verification
- `node --check` passes; HTML tag balance OK.
- New stub-DOM smoke (`tmp/app-smoke-r13.mjs`, 5 sections): Ark defaults and model placeholder; settings persistence; request hits exactly `https://ark.cn-beijing.volces.com/api/v3/chat/completions` with Bearer auth, no `/v1` segment and no Anthropic header, endpoint id sent as `model`; OpenAI/DeepSeek still use `/v1/chat/completions`; Anthropic still uses `/v1/messages`.
- r11 (DeepSeek) and r12 (Company Report) smokes remain green — no provider regressions.

## Follow-ups
- User pastes the full `ark-...` key and their Ark endpoint/model id in the live settings modal.
