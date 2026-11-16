# Build Log 008 — Job posting source research and Mon/Fri collection design

- Date: 2026-11-16
- Type: research / architecture decision (no application code changed)
- Phase: 2 (New Job Postings, pre-implementation)

## What changed
Added `research/job-posting-data-sources.md`, a sourced engineering reference produced from three parallel deep-research agents (ATS boards; SG/aggregator APIs; remote boards + scraping ToS) plus first-hand live probes of ~20 endpoints from this sandbox.

## Key outputs
- Confirmed Mon/Fri mechanism: scheduled GitHub Actions cron `17 0 * * 1,5` (UTC), collectors write and commit `data/postings.json`; documented the 60-day inactivity and queue-delay caveats.
- Tier 1 keyless sources all live-verified: MyCareersFuture (~87k SG jobs, entry-level enum filter), Greenhouse (GovTech SG confirmed), Lever, Jobicy (`geo=singapore`), Himalayas (`country=SG`, 2,360 roles).
- Tier 2 keyed: Adzuna sg (personal-use licence caveat), Jooble sg (100 req/day, per-country key).
- Excluded with evidence: LinkedIn, Indeed, Glassdoor, JobStreet/SEEK (no public read API + ToS bans + blocking), WWR/Arbeitnow (Cloudflare 403 from datacenter), The Muse, Glints/NodeFlair.
- Mainstream coverage alternatives ranked: MCF + ATS-at-source, optional JSearch free tier, LinkedIn/Indeed alert-email ingestion, manual paste; managed scraping APIs rejected from default design.
- Normalized record schema, dedupe key, per-source failure isolation, pacing and secret layout specified; five pilot checks listed.

## Verification
- Every selected Tier-1 endpoint returned HTTP 200 from a datacenter host without browser, token or geo requirements during research.
- Discrepancies found in probes were reconciled (Ashby requires GET not POST; MCF one-off IPv6 failure confirmed transient).
- Research is point-in-time (2026-11-16); runner-specific re-verification is explicitly written into the pilot checklist.

## Follow-ups
- User decisions outstanding from pilot list: JSearch adoption, email-alert ingestion, employer→ATS mapping.
- Next implementation step: `.github/workflows/collect-jobs.yml` + `collectors/` package once pilot keys are registered.
