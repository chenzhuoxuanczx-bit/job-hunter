---
name: job-posting-search
description: Search and verify recent online job postings by role/function, location and seniority. Use when asked to find, list, collect or "scrape" current job openings from job boards, ATS career pages or mainstream platforms (LinkedIn, Indeed, Glassdoor, JobStreet, Greenhouse, Lever, Workday, MyCareersFuture, etc.). Discovers postings via web search, verifies them through licensed public APIs/feeds, and returns a normalized two-tier JSON result (verified vs. clearly-labeled unverifiable). Never performs authenticated or challenge-bypassing scraping.
---

# Job posting search

Reusable workflow for finding **recent, real** job postings. The contract is discover-verify-normalize, because raw web-search results contain stale, misleveled and unverifiable listings (in field tests roughly one in three hits was expired or wrong-level).

## Hard boundaries (non-negotiable)

1. Never log into, automate, or bypass anti-bot controls on LinkedIn, Indeed, Glassdoor, JobStreet/SEEK or any platform whose terms prohibit automated access. No Selenium/Playwright stealth, no CAPTCHA solving, no residential proxies, no cookie/session injection.
2. A `403`/`503`/Cloudflare challenge is a **skip condition**, not a problem to defeat. Mark the candidate `unverifiable` and move on.
3. Only consume documented public APIs/RSS/feeds, or ordinary public career pages that respond without authentication. Respect rate limits: ≥0.5s spacing, honor `429`/`Retry-After`, max 2 requests/second overall.
4. Preserve the canonical apply URL and attribute the source. Store structured facts and short excerpts — never mirror full job-description HTML into user-facing output.
5. Every returned record carries a `verification` block. Do not present unverifiable aggregator links as confirmed openings.

## Inputs (confirm missing values once, then proceed)

| Parameter | Default | Notes |
|---|---|---|
| `keywords` / function | required | e.g. "product marketing", "data engineer" |
| `location` | `Singapore` | City/country; drives country filters |
| `country` (ISO-2) | `SG` | API-level filter where supported |
| `seniority` | `entry,junior,associate,executive,intern,graduate` | Drop roles whose JD demands more experience than requested |
| `count` | `10` | Target number of verified records |
| `recency_days` | `30` | Prefer postings published within window |
| `companies` | empty | Optional employer allow-list |

## Workflow

### Step 1 — Plan queries (no tools yet)
Generate 4–8 query variants per request using `references/query-playbook.md`: title synonyms (executive/associate/intern/graduate/trainee), `site:` operators for target employers and ATS hosts, and the default country. Include at least one variant scoped to each known ATS the target employers use.

### Step 2 — Parallel discovery
Issue all `web_search` calls in one parallel batch (never serial). Collect title, company, URL, snippet, apparent freshness. Ignore SEO-farm listicles; keep only pages that look like individual postings or employer boards.

### Step 3 — Triage and dedupe
Group candidates by normalized `company + title + city`. One real opening appears on many boards; prefer the employer-direct or ATS URL over aggregator mirrors. Discard anything outside location/seniority scope based on snippet evidence, but keep uncertain ones for verification rather than guessing.

### Step 4 — Verify (the differentiating step)
For each candidate, in this order — stop at the first conclusive result:

1. **Known ATS/API host** → use `scripts/discover_board.py` against the public endpoint (Greenhouse, Lever, Ashby, SmartRecruiters, Workday CXS, MyCareersFuture, Jobicy, Himalayas). Catalog of patterns, auth and quirks: `references/source-catalog.md`.
2. **Ordinary public career page** → `scripts/verify_posting.py <url>` and classify: `live` (200 + posting content), `expired` (404/410), `blocked` (403/challenge → unverifiable), `unknown` (timeout).
3. **Big-four aggregator link** (LinkedIn/Indeed/Glassdoor/JobStreet) → do not attempt fetch; mark Tier 2 `unverifiable` with the search snippet as evidence and its apparent posted date.

Run independent verifications in parallel batches; cap each candidate at 3 attempts, then switch approach or mark unknown.

### Step 5 — Normalize
Pipe verified raw payloads through `scripts/normalize.py --source <kind>` to produce the common record schema below. The script adds `dedupe_key`, timestamps and the verification block; do not hand-build records when a source adapter exists.

### Step 6 — Return two tiers

**Tier 1 — verified** (default ordering): confirmed live via API/feed/public page within this run.
**Tier 2 — unverifiable**: mainstream-platform search hits that could not be machine-verified, each labeled with reason (`blocked_from_datacenter_ip`, `search_index_only`) and the phrase "verify manually before applying".

Return a compact markdown table (title, company, level evidence, posted date, tier, link) plus the machine-readable JSON when the caller is another automation. State counts and any sources that failed, never silently.

## Output schema

```json
{
  "source": "mycareersfuture|greenhouse|lever|ashby|smartrecruiters|workday|jobicy|himalayas|remotive|remoteok|search-index",
  "source_id": "stable id within source",
  "title": "",
  "company": "",
  "location": { "country": "SG", "city": "", "lat": null, "lng": null },
  "url": "canonical apply/posting URL",
  "posted_at": "ISO-8601 or null",
  "fetched_at": "ISO-8601 UTC",
  "description_excerpt": "plain text, <=280 chars",
  "salary": { "min": null, "max": null, "currency": null, "period": null },
  "seniority": "entry|junior|associate|executive|intern|graduate|unknown",
  "remote": false,
  "dedupe_key": "sha1(normalized company|title|city)",
  "verification": {
    "tier": 1,
    "status": "verified|unverifiable|expired|unknown",
    "method": "ats-api|gov-api|board-api|public-page|search-index",
    "checked_at": "ISO-8601 UTC",
    "detail": "short reason for anything other than verified"
  }
}
```

## Efficiency rules

- Parallelize search calls and independent HTTP probes; the bundled scripts accept multiple arguments/queries in one invocation.
- Prefer one API call over many page fetches: a board endpoint returns whole-company listings in one response.
- Reuse probe results within the run; never re-verify the same URL twice.
- Large Ashby/board payloads: request gzip and allow 60s; Workday CXS pages at 20 rows/request, query cap ~2,000.
- After three failed attempts on a source, mark it failed in the run summary and continue — do not stall the batch.
- Total target: a 10-role verified run should stay under ~25 HTTP requests.

## Files

- `references/source-catalog.md` — endpoint patterns, auth, fields, SG behavior, known failure modes per source
- `references/query-playbook.md` — query-variant templates and employer→ATS discovery operators
- `scripts/discover_board.py` — query a public ATS/gov/board API; `python3 discover_board.py --help`
- `scripts/verify_posting.py` — liveness classifier for arbitrary public URLs (NDJSON out)
- `scripts/normalize.py` — source payload → common schema; stdlib-only Python 3
