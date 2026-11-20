# Source catalog — job posting endpoints

Condensed, implementation-facing reference. Endpoints below were live-verified 2026-11 from a datacenter host; re-confirm during implementation if a run fails. All scripts use a browser-like User-Agent and stdlib Python only.

## Tier 1 sources — licensed public APIs/feeds (verifiable from CI/datacenter)

### MyCareersFuture (Singapore government) — primary for SG
- List: `GET https://api.mycareersfuture.gov.sg/v2/jobs`
- Detail: `GET /v2/jobs/{uuid}`
- Auth: none. No documented quota; observed polite operation ~4 req/s.
- Params: `search` (keywords), `limit` (≤100), `page`, and **string-enum plural filters** — `positionLevels=Fresh/entry level`, `employmentTypes=Permanent`, `categories=Information Technology`. Wrong casing/singular names are silently ignored: assert result totals actually shrink when filtering.
- No working server-side location param; geo is per-record in `address` (lat/lng/districts/isOverseas).
- Fields: `uuid, title, description` (full HTML), `salary{minimum,maximum,type}`, `minimumYearsExperience, skills[], positionLevels[], postedCompany{name,uen}, address{}, metadata{jobPostId,createdAt,updatedAt}`.
- Public page: `https://www.mycareersfuture.gov.sg/job/{uuid}` (SPA — verify via API, not the page).
- Runner: friendly (AWS API Gateway, HTTP/2 200). One-off IPv6 hiccups observed — always retry once.

### Greenhouse Job Board API
- `GET https://boards-api.greenhouse.io/v1/boards/{token}/jobs?content=true`
- Auth: none. No pagination — returns all posts; no documented rate limit.
- No server-side location filter; filter client-side on `location.name`.
- Fields: `id, title, absolute_url, updated_at, first_published, location{name}, departments[], offices[], content` (HTML).
- SG employers confirmed: `govtech` (also routed via jobs.careers.gov.sg), `okx`, `binance` (EU host), `agoda`, `thoughtworks`, `avepoint`.
- EU host: `https://job-boards.eu.greenhouse.io/v1/boards/{token}/jobs` (e.g. Binance).

### Lever Postings API
- `GET https://api.lever.co/v0/postings/{slug}?mode=json` (EU tenants: `api.eu.lever.co`)
- Auth: none. Paging `skip`/`limit`; only application POSTs are rate-limited.
- Fields: `id, text, hostedUrl, applyUrl, categories{location,team,department}, country` (ISO-2, returned not filterable), `createdAt` (epoch ms), `descriptionPlain`.
- `location` param is exact-case string match; otherwise filter on `country==='SG'`.

### Ashby Job Board API
- `GET https://api.ashbyhq.com/posting-api/job-board/{name}` — **GET only** (POST returns 401).
- Auth: none. No pagination, all jobs in one response; boards can be multi-MB — always send gzip/`--compressed`, timeout ≥60s.
- Fields: `id, title, jobUrl, applyUrl, location, secondaryLocations[], address.addressCountry, publishedAt, descriptionPlain, workplaceType`.
- No server filter; client-side on location/country.

### SmartRecruiters Posting API
- `GET https://api.smartrecruiters.com/v1/companies/{id}/postings?limit=100&offset=0&country=sg`
- Auth: none for public feeds. `country` is **lowercase** ISO; uppercase returns zero.
- Plan-disabled feeds return `200` with `totalFound:0` — treat zero as "unknown", not success.
- Per-IP rate limiting; pace requests. List items have no body — detail endpoint carries `jobAd.sections`.

### Workday CXS (unofficial — use only when no official feed exists)
- List: `POST https://{tenant}.wd{N}.myworkdayjobs.com/wday/cxs/{tenant}/{site}/jobs`
- Body: `{"appliedFacets":{},"limit":20,"offset":0,"searchText":""}` with `Content-Type: application/json`.
- Detail: `GET …/wday/cxs/{tenant}/{site}{externalPath}`.
- Hard cap 20 rows/request (~2,000/query); `postedOn` is relative text; check each tenant's `robots.txt` first; backoff ≥0.7s, abort on challenge.
- Known SG tenants: Razer `razer.wd3…/Careers`, Capital Group `capgroup.wd1…/capitalgroupcareers`, SG Public Service `sggovterp.wd102…/PublicServiceCareers`.

### Remote/APAC boards (keyless)
- **Himalayas**: `GET https://himalayas.app/jobs/api/search?country=SG&q={kw}&limit=20&page=N`; keyless shared IP quota, keyed 60/min; 24h data cache. Fields include `seniority, locationRestrictions, applicationLink, pubDate`.
- **Jobicy**: `GET https://jobicy.com/api/jobs?geo=singapore&count=50` (also `geo=apac`); poll ≤hourly; attribution + original apply link required.
- **Remotive**: `GET https://remotive.com/api/remote-jobs?search={kw}&limit=N`; terms cap at 4 fetches/day; attribution required.
- **RemoteOK**: `GET https://remoteok.com/api` (full dump, no server filters; first array element is a legal notice). Weak SG coverage.

## Tier 2 — search-index only (never auto-fetch; label unverifiable)

| Platform | Why blocked |
|---|---|
| LinkedIn | No public jobs API; UA §8.2 + Crawling Terms ban bots; wildcard `Disallow: /`; authwalls/HTTP 999; injunction history (hiQ, Proxycurl) |
| Indeed (sg.indeed.com) | Publisher API dark since 2024; ToS §D.21 bans bots; robots blocks `/jobs/SG/` and APIs; DataDome + login wall |
| Glassdoor | v1 API `410 Gone` since Aug 2025; terms ban automated access; Cloudflare 9/10 difficulty |
| JobStreet / SEEK | Hirer-side GraphQL API only, docs state no programmatic job search; partner onboarding, no self-serve key |
| We Work Remotely / Arbeitnow | Feeds exist but return Cloudflare 403 from datacenter IPs — skip on challenge, never solve it |
| The Muse | Cloudflare-blocked from datacenter; no SG locations |
| Glints / NodeFlair / FastJobs | No public API; unofficial scrapers only |

## Response classification (verify_posting.py)

| Signal | Status | Handling |
|---|---|---|
| HTTP 200 with posting-shaped content | `live` → verified | Tier 1 |
| HTTP 404 / 410 | `expired` | Drop from results, note in run log |
| HTTP 403 / 503, `cf-mitigated`, "Just a moment" | `blocked` | Tier 2 unverifiable; do not retry with evasion |
| Timeout / DNS / 000 | `unknown` | One retry, then Tier 2 with reason |

## Compliance quick rules
- API/RSS consumption within posted terms = licensed use. Keep attribution, followed apply links, and do not re-submit listings to Google Jobs/LinkedIn/other aggregators.
- Store facts and short excerpts, not full mirrored descriptions.
- Personal-use caveat: Adzuna's free tier requires a paid licence if the product is ever monetised; it is excluded from the default keyless set.
