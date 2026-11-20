#!/usr/bin/env python3
"""Normalize raw discover_board.py payloads into the common job record schema.

Stdlib-only. Reads JSON from a file path or stdin, writes a JSON array of
records to stdout. Adds dedupe_key, UTC fetch timestamp and a verification
block. HTML descriptions are reduced to short plain-text excerpts.

Usage:
  python3 discover_board.py greenhouse --slug govtech | python3 normalize.py --source greenhouse
  python3 normalize.py --source workday --country SG --max 10 raw.json
"""
import argparse
import datetime as dt
import hashlib
import json
import re
import sys
import time

HTML_TAG = re.compile(r"<[^>]+>")
WS = re.compile(r"\s+")


def now_iso():
    return time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())


def strip_html(value, limit=280):
    if not value:
        return ""
    text = WS.sub(" ", HTML_TAG.sub(" ", value)).strip()
    return text[:limit].rstrip() + ("…" if len(text) > limit else "")


def dedupe_key(company, title, city):
    raw = "|".join([(company or "").strip().lower(), (title or "").strip().lower(),
                    (city or "").strip().lower()])
    return hashlib.sha1(raw.encode("utf-8")).hexdigest()[:16]


def base(source, source_id, title, company, url, method):
    return {
        "source": source, "source_id": str(source_id), "title": title or "",
        "company": company or "",
        "location": {"country": None, "city": None, "lat": None, "lng": None},
        "url": url or "", "posted_at": None, "fetched_at": now_iso(),
        "description_excerpt": "",
        "salary": {"min": None, "max": None, "currency": None, "period": None},
        "seniority": "unknown", "remote": False, "dedupe_key": "",
        "verification": {"tier": 1, "status": "verified", "method": method,
                         "checked_at": now_iso(), "detail": ""},
    }


def guess_seniority(title, excerpt=""):
    blob = ((title or "") + " " + (excerpt or "")).lower()
    for label, keys in (
        ("intern", ("intern", "traineeship")),
        ("graduate", ("graduate", "trainee", "apprenticeship")),
        ("entry", ("entry", "fresh", "assistant", "executive", "associate")),
        ("junior", ("junior", "jr")),
    ):
        if any(k in blob for k in keys):
            return label
    return "unknown"


def is_remote(*texts):
    return "remote" in " ".join(t or "" for t in texts).lower()


# ---------- per-source adapters ----------

def from_mcf(payload):
    out = []
    for j in payload.get("results", []):
        meta = j.get("metadata", {})
        company = (j.get("postedCompany") or {}).get("name")
        addr = j.get("address") or {}
        salary = j.get("salary") or {}
        excerpt = strip_html(j.get("description"))
        districts = addr.get("districts") or []
        city = None
        if districts and isinstance(districts[0], dict):
            city = districts[0].get("region") or (districts[0].get("location") or "").split(",")[0].strip() or None
        elif districts:
            city = str(districts[0])
        r = base("mycareersfuture", j.get("uuid"), j.get("title"), company,
                 f"https://www.mycareersfuture.gov.sg/job/{j.get('uuid')}", "gov-api")
        r["location"].update({"country": "SG", "city": city,
                              "lat": addr.get("lat"), "lng": addr.get("lng")})
        r["posted_at"] = meta.get("createdAt")
        r["description_excerpt"] = excerpt
        r["salary"].update({"min": salary.get("minimum"), "max": salary.get("maximum"),
                            "currency": "SGD", "period": (salary.get("type") or {}).get("salaryType", "").lower() or None})
        levels = j.get("positionLevels") or []
        r["seniority"] = "entry" if any("entry" in str(x).lower() or "fresh" in str(x).lower() for x in levels) else guess_seniority(j.get("title"), excerpt)
        r["remote"] = bool(j.get("flexibleWorkArrangements")) or is_remote(j.get("title"), excerpt)
        r["dedupe_key"] = dedupe_key(company, j.get("title"), r["location"]["city"])
        out.append(r)
    return out


def from_greenhouse(payload):
    out = []
    for j in payload.get("jobs", []):
        loc = (j.get("location") or {}).get("name") or ""
        city = loc.split(",")[0].strip() if loc else None
        excerpt = strip_html(j.get("content"))
        r = base("greenhouse", j.get("id"), j.get("title"), j.get("company_name"),
                 j.get("absolute_url"), "ats-api")
        r["location"].update({"country": "SG" if "singapore" in loc.lower() else None, "city": city})
        r["posted_at"] = j.get("first_published") or j.get("updated_at")
        r["description_excerpt"] = excerpt
        r["seniority"] = guess_seniority(j.get("title"), excerpt)
        r["remote"] = is_remote(loc, excerpt)
        r["dedupe_key"] = dedupe_key(j.get("company_name"), j.get("title"), city)
        out.append(r)
    return out


def from_lever(payload):
    out = []
    for j in payload if isinstance(payload, list) else []:
        cats = j.get("categories") or {}
        loc = cats.get("location") or ""
        excerpt = strip_html(j.get("descriptionPlain") or j.get("description"))
        created = j.get("createdAt")
        posted = dt.datetime.utcfromtimestamp(created / 1000).strftime("%Y-%m-%dT%H:%M:%SZ") if created else None
        r = base("lever", j.get("id"), j.get("text"), (j.get("company") or {}).get("name") if isinstance(j.get("company"), dict) else None,
                 j.get("hostedUrl") or j.get("applyUrl"), "ats-api")
        r["location"].update({"country": j.get("country"), "city": loc})
        r["posted_at"] = posted
        r["description_excerpt"] = excerpt
        r["seniority"] = guess_seniority(j.get("text"), excerpt)
        r["remote"] = (j.get("workplaceType") or "").lower() == "remote" or is_remote(loc)
        r["dedupe_key"] = dedupe_key(r["company"], j.get("text"), loc)
        out.append(r)
    return out


def from_ashby(payload):
    out = []
    for j in payload.get("jobs", []):
        addr = (j.get("address") or {}).get("postalAddress") or {}
        country = addr.get("addressCountry")
        city = addr.get("addressLocality")
        excerpt = strip_html(j.get("descriptionHtml") or j.get("descriptionPlain"))
        r = base("ashby", j.get("id"), j.get("title"), payload.get("companyName") or j.get("companyName"),
                 j.get("jobUrl") or j.get("applyUrl"), "ats-api")
        r["location"].update({"country": country, "city": city})
        r["posted_at"] = j.get("publishedAt")
        r["description_excerpt"] = excerpt
        r["seniority"] = guess_seniority(j.get("title"), excerpt)
        r["remote"] = bool(j.get("isRemote")) or (j.get("workplaceType") or "").lower() == "remote"
        r["dedupe_key"] = dedupe_key(r["company"], j.get("title"), city)
        out.append(r)
    return out


def from_smartrecruiters(payload):
    out = []
    for j in payload.get("content", []):
        loc = j.get("location") or {}
        company = (j.get("company") or {}).get("name")
        excerpt = strip_html(" ".join(str(s) for s in (j.get("customField") or [])))
        r = base("smartrecruiters", j.get("id"), j.get("name"), company, None, "ats-api")
        r["location"].update({"country": loc.get("country"), "city": loc.get("city")})
        r["posted_at"] = j.get("releasedDate")
        r["description_excerpt"] = excerpt
        r["seniority"] = guess_seniority(j.get("name"), excerpt)
        r["remote"] = bool(loc.get("remote")) or is_remote(loc.get("fullLocation"))
        r["dedupe_key"] = dedupe_key(company, j.get("name"), loc.get("city"))
        out.append(r)
    return out


def from_workday(payload):
    out = []
    for j in payload.get("jobPostings", []):
        path = j.get("externalPath") or ""
        loc = j.get("locationsText") or ""
        excerpt = strip_html(" ".join(j.get("bulletFields") or []))
        r = base("workday", j.get("bulletFields", [None])[0] or path, j.get("title"), None,
                 path, "ats-api")
        r["location"].update({"country": "SG" if "singapore" in loc.lower() else None,
                              "city": loc.split(",")[0].strip() if loc else None})
        r["posted_at"] = j.get("postedOn")  # relative text, e.g. "Posted 3 Days Ago"
        r["description_excerpt"] = excerpt
        r["seniority"] = guess_seniority(j.get("title"), excerpt)
        r["remote"] = (j.get("remoteType") or "").lower() not in ("", "onsite", "on_site")
        r["dedupe_key"] = dedupe_key(r["company"], j.get("title"), r["location"]["city"])
        out.append(r)
    return out


def from_himalayas(payload):
    out = []
    for j in payload.get("jobs", []):
        restrictions = j.get("locationRestrictions") or []
        countries = sorted({x.get("name") for x in restrictions if isinstance(x, dict) and x.get("name")})
        city = None
        excerpt = strip_html(j.get("excerpt") or j.get("description"))
        r = base("himalayas", j.get("guid") or j.get("id") or j.get("title"), j.get("title"),
                 j.get("companyName"), j.get("applicationLink") or j.get("url"), "board-api")
        r["location"].update({"country": countries[0] if countries else None, "city": city})
        r["posted_at"] = (str(j.get("pubDate")) if j.get("pubDate") else None)
        r["description_excerpt"] = excerpt
        r["salary"].update({"min": j.get("minSalary"), "max": j.get("maxSalary"),
                            "currency": j.get("currency"), "period": j.get("salaryPeriod")})
        seniority = j.get("seniority")
        r["seniority"] = (seniority[0].lower() if isinstance(seniority, list) and seniority
                          else guess_seniority(j.get("title"), excerpt))
        r["remote"] = True  # Himalayas is a remote-work board
        r["dedupe_key"] = dedupe_key(j.get("companyName"), j.get("title"), city)
        out.append(r)
    return out


def from_jobicy(payload):
    out = []
    for j in payload.get("jobs", []):
        excerpt = strip_html(j.get("jobExcerpt") or j.get("jobDescription"))
        r = base("jobicy", j.get("id"), j.get("jobTitle"), j.get("companyName"),
                 j.get("url"), "board-api")
        r["location"].update({"country": j.get("jobGeo"), "city": None})
        r["posted_at"] = j.get("pubDate")
        r["description_excerpt"] = excerpt
        r["seniority"] = (str(j.get("jobLevel") or "").lower() or guess_seniority(j.get("jobTitle"), excerpt))
        r["remote"] = True
        r["dedupe_key"] = dedupe_key(j.get("companyName"), j.get("jobTitle"), None)
        out.append(r)
    return out


ADAPTERS = {
    "mcf": from_mcf, "greenhouse": from_greenhouse, "lever": from_lever,
    "ashby": from_ashby, "smartrecruiters": from_smartrecruiters,
    "workday": from_workday, "himalayas": from_himalayas, "jobicy": from_jobicy,
}


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--source", required=True, choices=sorted(ADAPTERS))
    ap.add_argument("--country", help="keep only records matching this country code")
    ap.add_argument("--q", help="case-insensitive keyword filter over title/company/excerpt")
    ap.add_argument("--max", type=int)
    ap.add_argument("path", nargs="?", help="JSON file; defaults to stdin")
    args = ap.parse_args()

    raw = open(args.path, encoding="utf-8").read() if args.path else sys.stdin.read()
    payload = json.loads(raw)
    if isinstance(payload, dict) and "_meta" in payload:
        payload.pop("_meta", None)
    records = ADAPTERS[args.source](payload)

    if args.country:
        wanted = args.country.upper()
        records = [r for r in records if (r["location"].get("country") or "").upper() == wanted
                   or r["source"] in ("jobicy", "himalayas")]  # geo boards pre-scoped
    if args.q:
        needle = args.q.lower()
        records = [r for r in records if needle in (r["title"] + r["company"] + r["description_excerpt"]).lower()]
    if args.max:
        records = records[:args.max]
    print(json.dumps(records, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
