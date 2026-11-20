# Query playbook — discovery before verification

Web search is the discovery layer only. Every candidate must be verified through a source in `source-catalog.md` before it enters Tier 1.

## Query variant matrix

Run 4–8 variants per request, all in one parallel batch. Combine a title-synonym axis with a source/operator axis.

### Axis A — title synonyms (swap into every base query)
- Entry-level: `executive`, `associate`, `assistant`, `specialist`, `coordinator`
- Graduate: `graduate trainee`, `management trainee`, `graduate programme`, `apprenticeship`
- Intern: `intern`, `internship`, `traineeship`
- Function-qualified: `"{function} marketing"`, e.g. `"product marketing"`, `"performance marketing"`, `"brand marketing"`
- Avoid only the senior word (`manager`, `director`, `head`, `lead`, `senior`, `VP`) — search engines OR poorly; filter post-hoc instead.

### Axis B — source operators
- Employer-direct: `site:careers.{company}.com {function} Singapore`
- Greenhouse: `"{function}" "Singapore" site:job-boards.greenhouse.io` or `site:boards.greenhouse.io`
- Lever: `"{function}" Singapore site:jobs.lever.co`
- Workday: `"{function}" Singapore site:myworkdayjobs.com`
- Government: `site:mycareersfuture.gov.sg {function}`
- Generic freshness: `"{function}" Singapore jobs apply 2026` and `"{function}" graduate programme Singapore 2027`

### Worked example — entry-level product marketing, Singapore
1. `"product marketing executive" Singapore job apply`
2. `graduate trainee marketing programme Singapore 2026`
3. `junior product marketing role Singapore careers site`
4. `entry level product marketing manager jobs Singapore`
5. `associate product marketing manager Singapore hiring`
6. `"product marketing" Singapore site:myworkdayjobs.com`
7. `"product marketing" Singapore site:job-boards.greenhouse.io`
8. `marketing intern product Singapore site:mycareersfuture.gov.sg`

## Employer → ATS discovery

When given a company name instead of a URL:
1. Search `{company} careers Singapore` and open the official career domain.
2. Inspect what backs it: URL/host reveals the ATS —
   - `boards.greenhouse.io/{token}` or `job-boards…greenhouse.io` → Greenhouse token
   - `jobs.lever.co/{slug}` → Lever slug
   - `jobs.ashbyhq.com/{name}` → Ashby name
   - `careers.smartrecruiters.com/{id}` → SmartRecruiters company id
   - `{tenant}.wd{N}.myworkdayjobs.com/{site}` → Workday tenant + site
3. Confirm with `scripts/discover_board.py` rather than scraping the rendered page.
4. If the career site is a custom domain with no ATS signature, search its network calls via a generic query: `"{company}" greenhouse OR lever OR workday OR ashby job posting`.

## Triage rules (before spending a verification request)

- **Drop immediately**: SEO listicles, "top 10 jobs" roundups, salary/advice articles, pages older than the recency window, non-SG locations.
- **Keep for verification**: individual posting pages, ATS board lists, employer career search pages, MCF detail links.
- **Dedupe key candidates** mentally on `company + normalized title + city`; keep the most authoritative URL (employer-direct > ATS > aggregator).
- **Level check from snippets**: titles or JD text mentioning 3+/5+ years are out of entry-level scope; "fresh graduate", "0-1 year", "1-3 years", "student or recent", "graduate programme" stay.
- Never trust a snippet's "posted X days ago" alone for Tier 1 — the API response carries the authoritative date.

## Three-strikes rule

If a source/approach returns noise, errors or blocks three times:
1. Switch paradigm (search → direct API call; HTML fetch → JSON endpoint; broad query → `site:` scoped).
2. If still failing, mark the source `failed` in the run summary with the reason and finish the remaining candidates.
3. Never escalate to stealth tooling, login, or CAPTCHA bypass — that converts a technical failure into a ToS breach.
