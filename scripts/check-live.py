#!/usr/bin/env python3
"""Fail if the live site is not the tree that was last deployed.

Exit 0 when live matches public/build.json (or when the live stamp is not
published yet), 1 on a real mismatch, 2 when the local stamp is missing.
"""
from __future__ import annotations

import json
import pathlib
import sys
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parent.parent
SITE = "https://www.getyahrootback.com"


def main() -> int:
    local = ROOT / "public" / "build.json"
    if not local.is_file():
        print(f"no local stamp: {local}", file=sys.stderr)
        return 2
    want = json.loads(local.read_text()).get("sha256", "")
    req = urllib.request.Request(f"{SITE}/build.json?cb={__import__('time').time()}",
                                 headers={"Cache-Control": "no-cache",
                                     "User-Agent": "Mozilla/5.0 (compatible; unbolt-watchdog/1.0)",
                                     "Accept": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=20) as r:
            live = json.load(r).get("sha256", "")
    except Exception as exc:  # noqa: BLE001
        print(f"live build.json unreachable: {exc}", file=sys.stderr)
        return 2
    if not live:
        print("live has no build stamp yet (pre-stamp deploy) — skipping")
        return 0
    if live != want:
        print(f"DRIFT: live {live} != tree {want}")
        return 1
    print(f"ok: live matches tree ({want[:12]})")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
