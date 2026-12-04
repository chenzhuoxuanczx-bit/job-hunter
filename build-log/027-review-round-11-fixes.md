# Build Log 027 — Review round 11 fixes (4 defects)

- Type: fix
- Phase: Company Report + shared LLM layer
- Driver: `artifacts/review/review_report.json` four open `code` findings, repaired through the flux-fix scenario-2 flow (two parallel repair units, semantic recheck, report writeback). Round 11 re-opened the DeepSeek migration item with a tighter scope (hostname → full origin) after the round-10 hostname-only guard.

## What changed

1. **Company settings open did not sync the credential-bound origin (`js/company.js`, `js/resume.js`)** — Company had its own modal initializer that backfilled key and base URL but could not reset the Resume module's private `confirmedOrigin`, so a stale draft origin could suppress the key-clearing guard. `resume.js` now exports its `openSettingsModal()` (which sets `confirmedOrigin` alongside the backfill); Company imports it and both entry points (toolbar button, unconfigured-generate branch) call the single shared initializer.
2. **Legacy Glassdoor reports still displayed/exported unsourced section 3 (`js/company.js`, `index.html`)** — the report cache under the same storage key is now a versioned record `{version, company, glassdoorUsed, unverified, markdown}`. `loadReport()` migrates legacy JSON-encoded markdown strings to `unverified: true` v1 records and passes object caches through. A visible notice in the result card marks legacy reports; copy and print go through `exportedMarkdown()`, which prefixes an unverified warning blockquote while the on-screen textarea keeps raw markdown. Fresh generations write verified v2 records.
3. **Glassdoor material followed the user across company changes (`js/company.js`)** — inputs gained a `glassdoorFor` binding set to the company name when material is entered (and cleared when material is emptied). `glassdoorMaterialReady()` gates the prompt block on material non-empty AND bound company === current company. When stale material is omitted, a state notice names both companies and the signal survives the "report ready" message; the v2 record's `glassdoorUsed` reflects what was actually sent.
4. **DeepSeek migration still rewrote models on non-default ports (`js/llm-client.js`)** — the legacy `deepseek-chat` normalization now compares the parsed `URL.origin` of the configured base URL against the origin of `PROVIDER_DEFAULTS.deepseek.baseUrl` (`https://api.deepseek.com`), not `hostname` alone. Same-hostname custom ports, other protocols, gateways/proxies/IPs and unparseable URLs all keep the user's configured model name; the function never throws.

## Files touched
- `js/company.js`, `js/resume.js`, `js/llm-client.js`, `index.html`
- Docs: this entry, `state.md` (D034), `lesson.md` (L026)
- No dependency changes. Storage evolution: company report cache string → versioned object (read-time migration, same key); company inputs gain one merge-safe `glassdoorFor` field.

## Test expectation updates (declared per fix rules)
- `tmp/app-smoke-r12.mjs`: the report-cache assertion updated from a JSON string to the new versioned record shape (`markdown` / `unverified:false` / `version:2`) — assertion strength preserved, reflecting the intentional cache format change from fix 2.

## Verification
- `node --check` clean on all touched modules; HTML tag balance intact.
- New `tmp/app-smoke-r15.mjs` (4 groups, all green): exact-origin migration matrix (official host migrates; custom host, same-host custom port, http, http+port, malformed URL, non-DeepSeek provider all preserve the model); stale-origin modal scenario proving the shared initializer rebinds `confirmedOrigin` and clears the key; material/company binding across change/revert/clear; legacy/garbage/fresh report-cache paths including notice, copy and print warning behavior.
- Full regression: r5–r15 PASS. r4 remains a pre-existing stale Summary seed harness failure, identical on the pre-change commit.
- flux-fix semantic recheck: 4/4 double-green; upstream review report writeback limited to `status` / `fix_summary` / `fix_diff` on the four unique ids, Markdown re-rendered by the skill renderer.

## Follow-ups
- None blocking.
