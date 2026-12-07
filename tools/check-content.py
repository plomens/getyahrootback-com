#!/usr/bin/env python3
"""Fail if a page loses content against tools/content-baseline.json.

Baseline: `python3 tools/check-content.py --write`.
Check:    `python3 tools/check-content.py`
Exit 1 on: missing page, headings decreased, or words down more than 10%.
"""
from __future__ import annotations

import json
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
PUB = ROOT / "public"
BASE = ROOT / "tools" / "content-baseline.json"


def stats(p: pathlib.Path) -> dict:
    s = p.read_text(errors="ignore")
    text = re.sub(r"<script.*?</script>|<style.*?</style>", "", s, flags=re.S)
    text = re.sub(r"<[^>]+>", " ", text)
    return {
        "words": len(text.split()),
        "headings": len(re.findall(r"<h[1-3][\s>]", s)),
        "title": (re.search(r"<title>(.*?)</title>", s, re.S) or [None, ""])[1].strip(),
    }


def build() -> dict:
    out = {}
    for p in sorted(PUB.rglob("*.html")):
        out["/" + p.relative_to(PUB).as_posix()] = stats(p)
    return out


def main() -> int:
    if "--write" in sys.argv:
        BASE.write_text(json.dumps(build(), indent=0, sort_keys=True) + "\n")
        print(f"baseline written: {len(build())} pages")
        return 0
    base = json.loads(BASE.read_text())
    now = build()
    bad = 0
    for rel, old in base.items():
        cur = now.get(rel)
        # A page that exists only to redirect (folded into another page) has no
        # content of its own; compare it on existence, not on word count.
        page = PUB / rel.lstrip("/")
        if page.exists() and 'http-equiv="refresh"' in page.read_text(errors="ignore"):
            continue
        if cur is None:
            print(f"MISSING {rel}")
            bad += 1
            continue
        if cur["headings"] < old["headings"]:
            print(f"HEADINGS {rel}: {old['headings']} -> {cur['headings']}")
            bad += 1
        if old["words"] and cur["words"] < old["words"] * 0.90:
            print(f"WORDS {rel}: {old['words']} -> {cur['words']}")
            bad += 1
    if bad:
        print(f"FAIL: {bad} regression(s)")
        return 1
    print(f"content ok: {len(base)} pages, no loss against baseline")
    return 0


if __name__ == "__main__":
    sys.exit(main())
