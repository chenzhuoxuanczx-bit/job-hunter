#!/usr/bin/env python3
"""Classify whether public job-posting URLs are live, expired, or blocked.

Stdlib-only. Prints one NDJSON line per URL. Never attempts to bypass
anti-bot challenges: a 403/Cloudflare response is reported as 'blocked',
which callers must treat as a skip condition.

Usage:
  python3 verify_posting.py URL [URL ...] [--timeout 15]
"""
import argparse
import gzip
import io
import json
import socket
import sys
import time
import urllib.error
import urllib.request

UA = ("Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 "
      "(KHTML, like Gecko) Chrome/126.0 Safari/537.36")
CHALLENGE_MARKERS = (b"just a moment", b"cf-mitigated", b"challenge-platform",
                     b"verify you are human", b"attention required")


def fetch(url, timeout):
    req = urllib.request.Request(url, headers={
        "User-Agent": UA,
        "Accept": "text/html,application/json,application/xhtml+xml",
        "Accept-Language": "en-SG,en;q=0.9",
    })
    started = time.time()
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            raw = resp.read(200_000)
            if resp.headers.get("Content-Encoding") == "gzip":
                try:
                    raw = gzip.GzipFile(fileobj=io.BytesIO(raw)).read()
                except OSError:
                    pass
            return {"http_status": resp.status, "final_url": resp.geturl(),
                    "bytes": len(raw), "body": raw, "elapsed_ms": int((time.time() - started) * 1000),
                    "server": resp.headers.get("Server", "")}
    except urllib.error.HTTPError as e:
        raw = e.read(20_000) if hasattr(e, "read") else b""
        return {"http_status": e.code, "final_url": url, "bytes": len(raw),
                "body": raw, "elapsed_ms": int((time.time() - started) * 1000),
                "server": e.headers.get("Server", "") if e.headers else ""}
    except (urllib.error.URLError, socket.timeout, TimeoutError, OSError) as e:
        return {"http_status": None, "final_url": url, "bytes": 0, "body": b"",
                "elapsed_ms": int((time.time() - started) * 1000), "server": "",
                "error": type(e).__name__ + ": " + str(e)[:160]}


def classify(result):
    if result.get("http_status") is None:
        return "unknown", "network error: " + result.get("error", "unreachable")
    status = result["http_status"]
    body = result["body"].lower()
    if status in (403, 429, 503) or any(m in body for m in CHALLENGE_MARKERS):
        return "blocked", f"anti-bot/challenge response (HTTP {status})"
    if status in (404, 410):
        return "expired", f"HTTP {status} — posting removed"
    if 200 <= status < 300:
        return "live", f"HTTP {status}, {result['bytes']} bytes"
    if 300 <= status < 400:
        return "unknown", f"unexpected redirect status {status}"
    return "unknown", f"HTTP {status}"


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("urls", nargs="+")
    ap.add_argument("--timeout", type=int, default=15)
    args = ap.parse_args()
    for url in args.urls:
        result = fetch(url, args.timeout)
        status, detail = classify(result)
        out = {
            "url": url,
            "verification_status": status,
            "detail": detail,
            "http_status": result["http_status"],
            "final_url": result["final_url"],
            "server": result["server"],
            "elapsed_ms": result["elapsed_ms"],
            "checked_at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        }
        print(json.dumps(out, ensure_ascii=False))
        sys.stdout.flush()
        time.sleep(0.5)  # polite spacing


if __name__ == "__main__":
    main()
