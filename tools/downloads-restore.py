#!/usr/bin/env python3
"""Restore the download counter baseline from a snapshot.

What this can restore: the KV baseline (`downloads:base`) — the part that is
ours to write. What it cannot restore: the Durable Object's own counters, which
have no public write API. If the DO loses data, the snapshot still tells you
exactly what every file had at snapshot time, so the baseline can be set to
cover the difference instead of guessing a round number.

Usage:
  python3 tools/downloads-restore.py                # use downloads:latest from KV
  python3 tools/downloads-restore.py state/downloads-2026-11-10.json
  python3 tools/downloads-restore.py --dry-run ...
"""
from __future__ import annotations

import json
import pathlib
import sys
import urllib.parse
import urllib.request

TOKEN = pathlib.Path.home() / ".config/cloudflare/token"
ACCOUNT = "e8b8ad59afc418b73e2bbecfd96727ed"
NAMESPACE = "b9949d1e7c2448f0a178d426000bd9b8"
BASE_KEY = "downloads:base"
LATEST_KEY = "downloads:latest"


def kv(method: str, key: str, body: bytes | None = None) -> dict:
    token = TOKEN.read_text().strip()
    url = ("https://api.cloudflare.com/client/v4/accounts/%s/storage/kv/namespaces/%s/values/%s"
           % (ACCOUNT, NAMESPACE, urllib.parse.quote(key, safe="")))
    req = urllib.request.Request(url, method=method, data=body,
                                 headers={"Authorization": f"Bearer {token}",
                                          "Content-Type": "text/plain"})
    return json.load(urllib.request.urlopen(req, timeout=60))


def main(argv: list[str]) -> int:
    args = [a for a in argv[1:] if not a.startswith("-")]
    dry = "--dry-run" in argv

    if args:
        snap = json.loads(pathlib.Path(args[0]).read_text())
        source = args[0]
    else:
        token = TOKEN.read_text().strip()
        url = ("https://api.cloudflare.com/client/v4/accounts/%s/storage/kv/namespaces/%s/values/%s"
               % (ACCOUNT, NAMESPACE, urllib.parse.quote(LATEST_KEY, safe="")))
        req = urllib.request.Request(url, headers={"Authorization": f"Bearer {token}"})
        snap = json.loads(urllib.request.urlopen(req, timeout=60).read())
        source = "downloads:latest"

    base = snap.get("base") or {}
    do = (snap.get("do") or {}).get("files") or {}
    print(f"snapshot: {source} at {snap.get('at')}")
    print(f"  files in snapshot: {len(do)}, baseline entries: {len(base)}")

    if dry:
        for name, value in sorted(base.items()):
            print(f"  would set {name:52} +{value}")
        return 0

    body = json.dumps(base).encode()
    res = kv("PUT", BASE_KEY, body)
    print("baseline restored:", res.get("success"))
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv))
