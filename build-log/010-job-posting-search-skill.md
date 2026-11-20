# Build Log 010 — Reusable `job-posting-search` skill

- Date: 2026-11-20
- Type: new capability / reusable agent skill
- Phase: 2 (New Job Postings tooling)

## What changed
Added a repo-level skill at `.claude/skills/job-posting-search/` that any LLM agent can invoke to find and verify recent job postings without scraping protected platforms.

## Layout
- `SKILL.md` — trigger description, hard safety boundaries (no auth scraping, no CAPTCHA bypass, 403 = skip), input contract with defaults, six-step discover→verify→normalize workflow, two-tier output model, common JSON schema, efficiency budget (~≤25 HTTP requests per 10-role run).
- `references/source-catalog.md` — exact endpoint patterns, auth, fields, SG behavior and failure modes for eight API sources plus the blocked mainstream platforms and response classification rules.
- `references/query-playbook.md` — query-variant matrix, `site:` operators, employer→ATS discovery, triage and three-strikes rules.
- `scripts/discover_board.py` — stdlib client for MCF, Greenhouse, Lever, Ashby, SmartRecruiters, Workday CXS, Himalayas, Jobicy; gzip, browser UA, bounded retry on 429/5xx with backoff.
- `scripts/verify_posting.py` — URL liveness classifier emitting NDJSON statuses `live | expired | blocked | unknown`.
- `scripts/normalize.py` — per-source adapters mapping raw payloads to the project's common record schema with `dedupe_key`, timestamps, salary, seniority inference and tier-1 verification block.

## Design decisions (user-confirmed)
- Repo-level location (version-controlled with Job Hunter).
- Two-tier trust: Tier 1 verified via API/public page; Tier 2 clearly-labeled unverifiable aggregator links with manual-check warning.
- Bundled scripts for deterministic, reusable verification rather than prompt-only guidance.

## Verification (all live, 2026-11-20)
- `py_compile` clean on all three scripts.
- `verify_posting.py`: L'Oréal career page → live (200); WWR RSS and jobs agency → blocked (403 challenge), correctly not mislabeled.
- End-to-end discover→normalize runs succeeded against all eight sources; spot checks:
  - MCF returned SG roles with parsed salary/geo and entry-level inference (Sony Executive → `entry`).
  - Greenhouse `govtech`, Workday Razer (including PMM intern roles posted the same day), Lever Spotify SG, Ashby OpenAI SG, SmartRecruiters ServiceNow `country=sg`, Himalayas and Jobicy all produced schema-valid records.
- Bugs found and fixed during testing: argparse attribute typo in verify script; `str.join` arity and MCF dict-shaped `districts` in normalizer; added HTTP retry after observing transient MCF 504/000 and Workday 429 (server-side, recovered on retry — scripts now fail with structured JSON instead of crashing).

## Follow-ups
- Wire the skill's normalized output into the future Mon/Fri GitHub Actions collector (same schema already specified in `research/job-posting-data-sources.md`).
- Add Adzuna/Jooble keyed adapters when API keys are registered.
- Consider promoting to user-level skills once proven across another project.
