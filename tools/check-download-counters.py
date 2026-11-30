#!/usr/bin/env python3
"""Guard the download counters against the two ways they broke before.

1. The pill only appeared for links carrying a `download` attribute, so every Windows
   .exe program silently had none, and the counters were invisible whenever a card was
   rewritten. The page must still ship the counters mount point and the script.
2. The number was stored per file name, so each release restarted at zero and the pill
   vanished with it. `/__downloads__` now aggregates per product+platform, which only
   works if every artifact on the page matches a family in `src/index.js`. A new tool
   with an unmatched file name would quietly fall back to the per-file number — this
   check fails the build instead.

Usage: python3 tools/check-download-counters.py
"""
from __future__ import annotations

import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PAGE = ROOT / "public" / "downloads" / "index.html"
WORKER = ROOT / "src" / "index.js"
PLATFORMS = {"apk", "deb", "exe"}

ARTIFACT_HREF = re.compile(r'href="/downloads/([^"?]+\.(?:apk|deb|exe))"', re.I)


def families(worker_src: str) -> list[tuple[str, re.Pattern[str]]]:
    block = worker_src[worker_src.index("var DL_FAMILIES = ["):]
    block = block[: block.index("];")]
    found = re.findall(r'\[\s*"([^"]+)"\s*,\s*/(.+?)/i\s*\]', block)
    return [(name, re.compile(pattern, re.I)) for name, pattern in found]


def main() -> int:
    problems: list[str] = []
    page = PAGE.read_text(encoding="utf-8")
    worker = WORKER.read_text(encoding="utf-8")

    if 'id="dl-total"' not in page:
        problems.append("downloads page lost its #dl-total mount point")
    if not re.search(r'src="/assets/downloads\.js\?v=[0-9a-f]{8}"', page):
        problems.append("downloads page does not load downloads.js with a content-hash token — "
                        "add downloads.js to ASSETS in tools/bump-asset-token.py and rerun it")

    table = families(worker)
    if not table:
        problems.append("could not read DL_FAMILIES from src/index.js")

    # Every page that reserves a [data-dl] count slot must load the filler, or the row
    # ships a permanent "—" (that is exactly how the EDL loader table lost its numbers).
    for page_file in (ROOT / "public").rglob("*.html"):
        text = page_file.read_text(encoding="utf-8", errors="ignore")
        if 'data-dl="' in text:
            if not re.search(r'src="/assets/downloads\.js\?v=[0-9a-f]{8}"', text):
                problems.append(f"{page_file.relative_to(ROOT)} has [data-dl] slots but does not load downloads.js")

    seen: set[str] = set()
    unmatched: list[str] = []
    for name in ARTIFACT_HREF.findall(page):
        if name in seen:
            continue
        seen.add(name)
        ext = name.rsplit(".", 1)[-1].lower()
        if ext not in PLATFORMS:
            continue
        if not any(pattern.search(name) for _, pattern in table):
            unmatched.append(name)

    if unmatched:
        problems.append("no DL_FAMILIES entry for: " + ", ".join(sorted(unmatched))
                        + " — the counter would restart at zero for these")

    if problems:
        print("check-download-counters: FAIL", file=sys.stderr)
        for p in problems:
            print(f"  - {p}", file=sys.stderr)
        return 1
    print(f"check-download-counters: ok — {len(seen)} artifact link(s), all aggregated per product")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
