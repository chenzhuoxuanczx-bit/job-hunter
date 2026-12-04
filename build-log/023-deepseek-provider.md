# Build Log 023 — DeepSeek provider support in Resume Modification

- Type: feature
- Phase: 4 (Resume Modification extension)

## What changed
Added DeepSeek as a first-class provider option in the LLM settings modal, alongside Anthropic and OpenAI-compatible.

- `js/resume.js`: new `PROVIDER_DEFAULTS.deepseek = { baseUrl: 'https://api.deepseek.com', model: 'deepseek-chat' }`. DeepSeek speaks the OpenAI chat-completions protocol, so selecting it reuses the existing `callOpenAi` adapter (`POST /v1/chat/completions`, Bearer auth, system+user messages) with no new request code path — the dispatch only special-cases Anthropic.
- `index.html`: new select option "DeepSeek (OpenAI-compatible chat API)". Switching providers fills the base URL and model fields exactly as the other two options do; users can still override either field (e.g. `deepseek-reasoner`) or point at a compatible gateway.
- Existing URL normalization handles a base entered with a trailing `/v1` without doubling the version segment, and existing validation (http(s) base URL, model + key required) applies unchanged.

## Why
DeepSeek is a requested provider for this user's workflow; because its API is OpenAI-compatible, explicit support is just a curated default (correct endpoint, model name and label) rather than a new adapter, keeping the request surface small and tested through one code path.

## Files touched
- `js/resume.js`, `index.html`
- Docs: this entry, `state.md` (D030)
- No new dependencies; settings storage shape unchanged (the `provider` field gains one allowed value).

## Verification
- `node --check` passes; HTML tag balance OK; module serves 200.
- New stub-DOM smoke (`tmp/app-smoke-r11.mjs`, 4 sections): provider switch fills DeepSeek defaults; settings persist; generation calls `https://api.deepseek.com/v1/chat/completions` with `Bearer` auth (and no Anthropic header), correct model and chat message shape, and renders the response; trailing-`/v1` base normalizes correctly.
- Round-10 resume smoke still passes — no regression for Anthropic/OpenAI paths.

## Follow-ups
- User supplies their DeepSeek API key in the live settings modal; key remains local-only in localStorage like the other providers.
