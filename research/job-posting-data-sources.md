# Job posting data sources and collection design

- Research date: 2026-11-16
- Scope: sources for the New Job Postings component, refreshed every Monday and Friday for a Singapore-based junior data/analytics job hunt
- Method: every endpoint below was live-probed from a datacenter Linux host (the closest available proxy to a GitHub-hosted Ubuntu runner) during this research; legal/quota claims trace to fetched docs/pages, URLs inline

## 1. TL;DR

The site is static (GitHub Pages, no server), so the Mon/Fri refresh runs as a **scheduled GitHub Actions workflow** that collects from licensed public APIs/RSS, normalizes into one JSON file, and commits it. There is no legal, reliable way to automate LinkedIn, Indeed, Glassdoor or JobStreet from a cron job: none offers a public read API, their terms ban automated access, and datacenter IPs are challenged or blocked. Mainstream-platform coverage is instead reached indirectly — MyCareersFuture (which carries EP-advertised mainstream roles), employer-direct ATS feeds, a licensed Google-for-Jobs wrapper, or email-alert ingestion.

## 2. Monday/Friday refresh architecture

- Workflow trigger: `schedule: cron: '17 0 * * 1,5'` — 00:17 UTC every Monday and Friday (08:17 SGT). Minute 17 avoids the top-of-hour congestion where GitHub queues are longest and jobs can be dropped. Schedules run in UTC by default and only on the default branch ([GitHub docs](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule)).
- Steps: checkout → setup-python → run one collector module per source (independent try/catch so one failure never blocks the others) → normalize/dedupe → write `data/postings.json` → commit only if content changed.
- Caveats baked into the design:
  - Scheduled runs can be delayed or, rarely, dropped under load — collection must be idempotent and diff-based, never assuming exact timing.
  - Scheduled workflows are auto-disabled after 60 days of no repository activity (public repos). Each successful collection commit counts as activity, so a healthy pipeline keeps itself alive; a failing pipeline needs a visible alert.
  - Keyed credentials live in repository secrets, never in the repo.
  - Every source gets retries with backoff, a descriptive User-Agent, last-good cache on failure, and treats a 403/challenge as a skip condition — never attempts to solve a CAPTCHA.

## 3. Source shortlist

### Tier 1 — build first (keyless, explicit terms, runner-verified 200)

| # | Source | Endpoint pattern | Auth | Key facts | SG fit |
|---|---|---|---|---|---|
| 1 | **MyCareersFuture** (WSG/GovTech) | `GET https://api.mycareersfuture.gov.sg/v2/jobs` | None | ~87k live postings; full HTML description, legal salary ranges, `positionLevels=Fresh/entry level`, `categories=Information Technology`; `limit`/`page` paging; no published quota | **Primary** — Singapore-exclusive; `search=data + IT category + entry-level` returned 125 roles in testing |
| 2 | **Greenhouse Job Board API** | `GET https://boards-api.greenhouse.io/v1/boards/{token}/jobs?content=true` | None | Returns all posts, no pagination, no documented limit; fields incl. `updated_at`, departments, offices, full content | **GovTech SG confirmed live** (`govtech`, 275 SG roles); OKX, Binance, Agoda also on Greenhouse |
| 3 | **Lever Postings API** | `GET https://api.lever.co/v0/postings/{slug}?mode=json` | None | `skip/limit` paging; full description in list; `country` code returned; only application POSTs are rate-limited | Spotify/Palantir SG roles verified; none of the named SG-HQ employers confirmed yet |
| 4 | **Jobicy** | `GET https://jobicy.com/api/jobs?geo=singapore&count=100` | None | JSON + RSS; poll at most hourly, random minute; attribution required; commercial use permitted with credit | `geo=singapore` and `geo=apac` both returned 200; 7-day feed window |
| 5 | **Himalayas** | `GET https://himalayas.app/jobs/api/search?country=SG` | None (optional key) | Keyless shared allowance; keyed 60 req/min, 10k/day; data refreshes every 24h so daily polling is enough; apply links must be preserved | `country=SG` returned 2,360 open roles in testing |

### Tier 2 — add after Tier 1 pilots (free key, terms-sensitive)

| # | Source | Endpoint pattern | Auth | Key facts | SG fit |
|---|---|---|---|---|---|
| 6 | **Adzuna `sg`** | `GET https://api.adzuna.com/v1/api/jobs/sg/search/{page}?app_id&app_key&what&where` | app_id + app_key | Free key instantly; **free tier covers personal use only — paid licence if the site is ever monetised**; snippet-only descriptions; attribution mandatory; no seniority field | SG country code supported; breadth supplement, not primary |
| 7 | **Jooble `sg`** | `POST https://sg.jooble.org/api/{KEY}` body `{keywords, location, page}` | per-country key in URL path | **100 requests/day**, resets 00:00 UTC; US key does not work for SG; snippet-only; redisplay is the intended use | Separate SG registration required; verify authenticated POST is not Cloudflare-challenged from a runner during pilot |

### Optional later (employer-specific, conditional reliability)

- **Ashby** — `GET https://api.ashbyhq.com/posting-api/job-board/{name}` (GET, not POST — POST returns 401). Keyless; boards can be multi-MB (OpenAI board 1.6MB gzipped, ~17.5s) so require `--compressed` and a 60s+ timeout. 37 SG roles at OpenAI in testing; US-startup-heavy.
- **SmartRecruiters** — `GET https://api.smartrecruiters.com/v1/companies/{id}/postings?country=sg` (lowercase ISO). Keyless, `limit` max 100, per-IP rate limiting; a plan-disabled feed returns 200 with `totalFound:0` — treat zero as "unknown", not success.
- **Workday CXS** — `POST https://{tenant}.wd{N}.myworkdayjobs.com/wday/cxs/{tenant}/{site}/jobs`. **Unofficial/undocumented**, 20 rows per request, ~2,000-result query cap, behind CDN bot defenses. Only use for employers with no other feed; honor each tenant's robots.txt, pace ≥0.7s, backoff on challenge. Singapore Public Service tenant `sggovterp.wd102…/PublicServiceCareers` verified (~988 postings).

## 4. Excluded from automated collection

| Target | Why |
|---|---|
| **LinkedIn** | No public job-search API; Job Posting API is partner-gated and [not accepting new partnerships](https://learn.microsoft.com/en-us/linkedin/talent/job-posting/api/overview). User Agreement §8.2 and separate Crawling Terms ban bots; wildcard `Disallow: /` in robots.txt; enforcement includes HTTP 999/authwalls and injunctions (hiQ settled for $500k + data deletion; Proxycurl enjoined 2025) |
| **Indeed** (incl. sg.indeed.com) | Publisher API closed 2020, dark since 2024; ToS §D.21 bans bots/scrapers and makes robots.txt the sole crawl licence; robots blocks `/jobs/SG/` and APIs; Cloudflare/DataDome + login wall after page 2; legacy RSS now returns 403 |
| **Glassdoor** | v1 API returns `410 Gone` since Aug 2025; enterprise-only; terms ban all automated access; Cloudflare difficulty rated 9/10, contribution login wall, datacenter IP blocks |
| **JobStreet / SEEK** | Post-2024 unification leaves only the hirer-side [SEEK API](https://developer.seek.com/introduction), whose docs state it "does not offer programmatic job search"; no self-serve key; terms deny storing/redisplaying listings |
| **Google for Jobs direct** | No retrieval API exists — only publishing-side JobPosting structured data/Indexing API; Custom Search API is closing to new customers (2027 sunset); Google is actively litigating SERP scrapers (SerpApi, 2025–26) |
| **We Work Remotely, Arbeitnow** | Feeds/API exist and work from other networks, but returned Cloudflare 403 on every datacenter attempt in this research — material runner risk; if added, must be skip-on-challenge with last-good cache |
| **The Muse** | Cloudflare 403/404 from datacenter IPs and no Singapore locations — unusable and irrelevant |
| **Glints, NodeFlair, FastJobs, Tech in Asia** | No public API; unofficial scrapers only, ToS-gray and fragile |

## 5. How mainstream-platform coverage is actually reached

1. **MyCareersFuture first.** Under Singapore's Fair Consideration Framework, roles requiring Employment Pass are advertised there first — mainstream openings that also appear on LinkedIn/Indeed/JobStreet frequently originate in this keyless API, with salary data the aggregators lack.
2. **Employer ATS feeds at the source.** LinkedIn/Indeed largely ingest postings from Greenhouse/Lever/Workday/Ashby; subscribing to the employer's own board captures the same posting cleanly. Build a company→ATS mapping table as employers are identified (GovTech→Greenhouse and SG Public Service→Workday already mapped).
3. **Licensed Google-for-Jobs wrapper (optional, budget gate).** JSearch (RapidAPI, 200 req/month free, then ~$25/mo) or SerpApi Google Jobs (100 searches/month free) return Google-indexed listings from LinkedIn/Indeed/Glassdoor/ZipRecruiter as normalized JSON. Pilot the free tier specifically for Singapore depth; expect duplicates (dedupe in the collector) and no ATS coverage.
4. **LinkedIn/Indeed job-alert emails → Gmail/Outlook API (optional).** Subscribe to platform job alerts, then read your own mailbox through official mail APIs in the same Mon/Fri workflow — uses their matching engine without touching their anti-bot layers or breading terms.
5. **Manual paste remains the safety net** in the New Job Postings UI for anything unique; human browsing is never prohibited, only automated extraction.
6. Managed scraping APIs (Bright Data, Apify actors) technically return big-four data but transfer rather than remove the ToS risk and add recurring cost — not part of the default design.

## 6. Legal framing (engineering summary, not legal advice)

- Calling a documented public API/RSS within its terms is **licensed use**; every Tier-1 board attaches conditions mechanically checkable in the payload: visible attribution with a followed link, preserved original apply URL, polling cadence, and no re-submission to Google Jobs/LinkedIn/other aggregators.
- The main US risk is **contract, not the CFAA**: *hiQ v. LinkedIn* showed public-page scraping likely isn't a CFAA violation, yet LinkedIn still won on breach-of-contract terms. Every lost case involved fake accounts, logged-in access, challenge bypass, or resale — all excluded from this design.
- Copyright covers expression, not facts (*Feist*): store structured facts (title, company, location, salary, dates) and short snippets; do not mirror full HTML job descriptions wholesale; keep the canonical link.
- robots.txt is advisory legally but contractually incorporated by Indeed/LinkedIn and a reliable blocking predictor — respect it.
- Adzuna's personal-use clause means the moment Job Hunter becomes commercial/public-monetised, that source needs a paid licence or removal.

## 7. Collector design details

**Normalized record schema**

```json
{
  "source": "mycareersfuture|greenhouse|lever|jobicy|himalayas|adzuna|jooble",
  "source_id": "string stable per source",
  "title": "",
  "company": "",
  "location": { "country": "SG", "city": "", "lat": null, "lng": null },
  "url": "canonical apply/posting URL",
  "posted_at": "ISO-8601",
  "fetched_at": "ISO-8601",
  "description_excerpt": "snippet or truncated, not full mirrored HTML",
  "salary": { "min": null, "max": null, "currency": "SGD", "period": "monthly" },
  "seniority": "entry|mid|senior|unknown",
  "remote": false,
  "dedupe_key": "sha1(normalized company|title|city)"
}
```

- **Dedupe**: `dedupe_key` plus canonicalized URL; merge duplicate postings across sources into one record carrying a `sources[]` list.
- **Filter assertions**: MyCareersFuture silently ignores misspelled enum params — the collector must assert response totals actually shrink when a filter is applied, and fail loudly otherwise.
- **Pacing**: default 0.5–1s spacing between calls; honor 429/`Retry-After`; Remotive caps at 4 fetches/day, Jobicy at hourly, Himalayas data only changes daily — Mon/Fri cadence is within every limit.
- **Failure model**: per-source try/catch, structured run log written to the commit (e.g. `data/last-run.json` with per-source status/counts), last-good `postings.json` retained, workflow fails (for notification) only if Tier-1 sources all fail.
- **Secrets**: `ADZUNA_APP_ID`, `ADZUNA_APP_KEY`, `JOOBLE_SG_KEY`, optional `JSEARCH_KEY` as GitHub Actions secrets.
- **Repo layout (proposed)**: `collectors/<source>.py`, `collectors/normalize.py`, `.github/workflows/collect-jobs.yml`, `data/postings.json`, `data/source-config.json` (board tokens/slugs and keyword lists).

## 8. Pilot checks before building the full workflow

1. Read MyCareersFuture's JS-rendered Terms of Use in a browser to confirm caching/attribution posture.
2. Register Jooble SG and Adzuna keys; verify both authenticated endpoints return 200 from a real GitHub runner (not just this sandbox).
3. JSearch free-tier pilot: measure how many distinct SG data roles it returns beyond MCF + ATS feeds before deciding whether it earns a slot.
4. Map each target employer (Shopee, Grab, Sea, DBS, Singtel, TikTok) to its ATS by inspecting its career page's network calls; only fall back to Workday CXS where no official board exists.
5. Decide whether LinkedIn email-alert ingestion is wanted (requires a Gmail/Outlook API consent setup).

## 9. Sources

### Live-verified endpoints (this research)
- MyCareersFuture: https://api.mycareersfuture.gov.sg/v2/jobs
- Greenhouse: https://boards-api.greenhouse.io/v1/boards/govtech/jobs · docs https://docs.greenhouse.io/job-board.html
- Lever: https://api.lever.co/v0/postings/spotify?mode=json · docs https://github.com/lever/postings-api
- Ashby: https://api.ashbyhq.com/posting-api/job-board/openai · docs https://developers.ashbyhq.com/docs/public-job-posting-api
- SmartRecruiters: https://api.smartrecruiters.com/v1/companies/servicenow/postings?country=sg · docs https://developers.smartrecruiters.com/docs/endpoints
- Workday CXS guide: https://github.com/cleanfeedsapi/workday-jobs-api
- Remotive: https://remotive.com/api/remote-jobs · https://github.com/remotive-com/remote-jobs-api
- RemoteOK: https://remoteok.com/api
- Jobicy: https://jobicy.com/api/jobs?geo=singapore · https://jobicy.com/jobs-rss-feed
- Himalayas: https://himalayas.app/jobs/api/search?country=SG · https://himalayas.app/docs/remote-jobs-api
- Working Nomads: https://www.workingnomads.com/api/exposed_jobs/
- data.gov.sg (macro stats only): https://data.gov.sg/api/action/datastore_search

### Platform terms / API status
- LinkedIn User Agreement: https://www.linkedin.com/legal/user-agreement · Crawling Terms: https://www.linkedin.com/legal/crawling-terms · Job Posting API: https://learn.microsoft.com/en-us/linkedin/talent/job-posting/api/overview
- Indeed terms: https://www.indeed.com/legal · API retirement analysis: https://jobspipe.dev/blog/indeed-api-guide
- Glassdoor API status: https://jobspipe.dev/sources/glassdoor
- SEEK API (no job search): https://developer.seek.com/use-cases/job-posting/reflecting-job-ads
- JobStreet/SEEK unification: https://jobspipe.dev/blog/jobstreet-api
- Google JobPosting structured data: https://developers.google.com/search/docs/applied-structured-data/job-posting
- JSearch pricing/caps: https://jobspipe.dev/blog/jsearch-api-direct · 2026 API comparison: https://jobspipe.dev/blog/best-jobs-api-2026
- Adzuna: https://developer.adzuna.com/docs/search · terms https://developer.adzuna.com/docs/terms_of_service
- Jooble REST: https://help.jooble.org/en/support/solutions/articles/60001448238-rest-api-documentation
- Anti-bot detection layers: https://github.com/feder-cr/invisible_playwright/wiki/selenium-detected-by-cloudflare · https://scrapfly.io/blog/posts/best-stealth-browsers
- hiQ settlement: https://www.proskauer.com/blog/hiq-and-linkedin-reach-proposed-settlement-in-landmark-scraping-case · EFF background: https://www.eff.org/deeplinks/2019/09/victory-ruling-hiq-v-linkedin-protects-scraping-public-data
- GitHub scheduled workflows: https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule

## 10. Limitations

- WWR/Arbeitnow 403s and several ToS pages (Glassdoor, MCF) could not be fetched headlessly; corroborated by third-party live checks dated Sep–Nov 2026 and must be re-confirmed during implementation.
- Live probes ran from a generic cloud host, not a literal GitHub/Azure runner IP; all selected Tier-1 endpoints returned 200 without browser, token or geo requirements, but runner-specific behavior is part of the pilot.
- Coverage counts (e.g. 125 junior MCF roles, 2,360 Himalayas SG) are point-in-time snapshots from 2026-11-16.
