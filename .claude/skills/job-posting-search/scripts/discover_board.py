#!/usr/bin/env python3
"""Query public job-board / ATS / government APIs for open postings.

Stdlib-only. One invocation per source; raw JSON goes to stdout so it can be
piped into normalize.py. Honors documented quirks (see references/source-catalog.md):
Ashby GET-only with gzip, Workday POST 20-row pages, SmartRecruiters lowercase
country, MCF string-enum plural filters.

Examples:
  python3 discover_board.py mcf --search "data engineer" --limit 20
  python3 discover_board.py greenhouse --slug govtech --search marketing
  python3 discover_board.py workday --tenant razer --host wd3 --site Careers --search "product marketing"
  python3 discover_board.py himalayas --country SG --q marketing
"""
import argparse
import gzip
import io
import json
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

UA = ("Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 "
      "(KHTML, like Gecko) Chrome/126.0 Safari/537.36")


def _request(url, method="GET", payload=None, timeout=60, retries=2):
    headers = {"User-Agent": UA, "Accept": "application/json",
               "Accept-Encoding": "gzip", "Accept-Language": "en-SG,en;q=0.9"}
    data = None
    if payload is not None:
        data = json.dumps(payload).encode("utf-8")
        headers["Content-Type"] = "application/json"
    last_error = None
    for attempt in range(retries + 1):
        req = urllib.request.Request(url, data=data, headers=headers, method=method)
        try:
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                raw = resp.read()
                if resp.headers.get("Content-Encoding") == "gzip":
                    raw = gzip.GzipFile(fileobj=io.BytesIO(raw)).read()
                return json.loads(raw.decode("utf-8"))
        except urllib.error.HTTPError as e:
            body = e.read(500) if hasattr(e, "read") else b""
            last_error = {"error": "http_error", "status": e.code, "url": url,
                          "body": body[:300].decode("utf-8", "replace")}
            # Retry only on rate limiting / gateway timeouts; client errors are final.
            if e.code not in (429, 500, 502, 503, 504) or attempt == retries:
                raise SystemExit(json.dumps(last_error, ensure_ascii=False))
        except (urllib.error.URLError, TimeoutError, OSError) as e:
            last_error = {"error": "network_error", "url": url, "detail": str(e)[:200]}
            if attempt == retries:
                raise SystemExit(json.dumps(last_error, ensure_ascii=False))
        time.sleep(2 * (attempt + 1))  # 2s, then 4s backoff
    raise SystemExit(json.dumps(last_error, ensure_ascii=False))


def _filter(items, title_contains=None, location_contains=None, max_items=None):
    out = []
    for item in items:
        blob = json.dumps(item, ensure_ascii=False).lower()
        if title_contains and title_contains.lower() not in blob:
            continue
        if location_contains and location_contains.lower() not in blob:
            continue
        out.append(item)
        if max_items and len(out) >= max_items:
            break
    return out


def cmd_mcf(a):
    params = {"limit": a.limit, "page": a.page}
    if a.search:
        params["search"] = a.search
    if a.country:
        params["country"] = a.country
    for enum in (a.enum or []):
        key, _, val = enum.partition("=")
        if key and val:
            params.setdefault(key, [] if key.endswith("s") else None)
            if isinstance(params.get(key), list):
                params[key] = val  # MCF accepts repeated enum as single value for basic queries
            else:
                params[key] = val
    url = "https://api.mycareersfuture.gov.sg/v2/jobs?" + urllib.parse.urlencode(params)
    return _request(url)


def cmd_greenhouse(a):
    host = "job-boards.eu.greenhouse.io" if a.eu else "boards-api.greenhouse.io"
    url = f"https://{host}/v1/boards/{a.slug}/jobs?content=true"
    data = _request(url)
    if a.search or a.location or a.max:
        data["jobs"] = _filter(data.get("jobs", []), a.search, a.location, a.max)
    return data


def cmd_lever(a):
    host = "api.eu.lever.co" if a.eu else "api.lever.co"
    params = {"mode": "json", "limit": a.limit}
    if a.search:
        params["location"] = a.search  # exact-match location per docs
    url = f"https://{host}/v0/postings/{a.slug}?" + urllib.parse.urlencode(params)
    data = _request(url)
    if a.location and not a.search:
        data = [j for j in data if a.location.lower() in json.dumps(j).lower()][:a.max or len(data)]
    if a.max and isinstance(data, list):
        data = data[:a.max]
    return data


def cmd_ashby(a):
    url = f"https://api.ashbyhq.com/posting-api/job-board/{a.slug}"
    data = _request(url, timeout=90)
    if a.search or a.location or a.max:
        data["jobs"] = _filter(data.get("jobs", []), a.search, a.location, a.max)
    return data


def cmd_smartrecruiters(a):
    params = {"limit": min(a.limit, 100), "offset": a.page * min(a.limit, 100)}
    if a.country:
        params["country"] = a.country.lower()  # lowercase ISO required
    if a.search:
        params["q"] = a.search
    url = (f"https://api.smartrecruiters.com/v1/companies/{a.slug}/postings?"
           + urllib.parse.urlencode(params))
    return _request(url)


def cmd_workday(a):
    url = (f"https://{a.tenant}.{a.host}.myworkdayjobs.com/wday/cxs/"
           f"{a.tenant}/{a.site}/jobs")
    body = {"appliedFacets": {}, "limit": min(a.limit, 20), "offset": a.page * min(a.limit, 20),
            "searchText": a.search or ""}
    return _request(url, method="POST", payload=body)


def cmd_himalayas(a):
    params = {"limit": a.limit, "page": a.page + 1}
    if a.country:
        params["country"] = a.country
    if a.q:
        params["q"] = a.q
    url = "https://himalayas.app/jobs/api/search?" + urllib.parse.urlencode(params)
    return _request(url)


def cmd_jobicy(a):
    params = {"count": min(a.limit, 100)}
    if a.country:
        params["geo"] = a.country.lower()
    if a.q:
        params["tag"] = a.q
    url = "https://jobicy.com/api/jobs?" + urllib.parse.urlencode(params)
    return _request(url)


def build_parser():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="kind", required=True)

    def add_common(p, slug_name="slug"):
        p.add_argument(f"--{slug_name}", required=True)
        p.add_argument("--search", help="keyword filter (applied client- or server-side per source)")
        p.add_argument("--location")
        p.add_argument("--limit", type=int, default=20)
        p.add_argument("--max", type=int, help="max items after client-side filtering")
        p.add_argument("--page", type=int, default=0)

    p = sub.add_parser("mcf"); p.add_argument("--search"); p.add_argument("--country", default="SG")
    p.add_argument("--limit", type=int, default=50); p.add_argument("--page", type=int, default=0)
    p.add_argument("--enum", action="append", help="MCF enum filter, e.g. positionLevels=Fresh/entry level")
    p.set_defaults(fn=cmd_mcf)

    p = sub.add_parser("greenhouse"); add_common(p); p.add_argument("--eu", action="store_true"); p.set_defaults(fn=cmd_greenhouse)
    p = sub.add_parser("lever"); add_common(p); p.add_argument("--eu", action="store_true"); p.set_defaults(fn=cmd_lever)
    p = sub.add_parser("ashby"); add_common(p); p.set_defaults(fn=cmd_ashby)
    p = sub.add_parser("smartrecruiters"); add_common(p); p.add_argument("--country", default="sg"); p.set_defaults(fn=cmd_smartrecruiters)

    p = sub.add_parser("workday")
    p.add_argument("--tenant", required=True); p.add_argument("--host", required=True, help="wd1/wd3/wd5/wd102...")
    p.add_argument("--site", required=True); p.add_argument("--search"); p.add_argument("--limit", type=int, default=20)
    p.add_argument("--page", type=int, default=0); p.set_defaults(fn=cmd_workday)

    p = sub.add_parser("himalayas"); p.add_argument("--country", default="SG"); p.add_argument("--q")
    p.add_argument("--limit", type=int, default=20); p.add_argument("--page", type=int, default=0); p.set_defaults(fn=cmd_himalayas)
    p = sub.add_parser("jobicy"); p.add_argument("--country", default="singapore"); p.add_argument("--q")
    p.add_argument("--limit", type=int, default=50); p.add_argument("--page", type=int, default=0); p.set_defaults(fn=cmd_jobicy)
    return ap


def main():
    args = build_parser().parse_args()
    started = time.time()
    result = args.fn(args)
    if isinstance(result, dict):
        result["_meta"] = {"source": args.kind, "elapsed_ms": int((time.time() - started) * 1000)}
    print(json.dumps(result, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
