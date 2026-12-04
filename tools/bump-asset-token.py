#!/usr/bin/env python3
"""Rewrite the cache-busting token on every stylesheet/script reference.

Why: the worker deliberately keeps each page's own `?v=` token, so a browser that
already has `style.css?v=147` keeps using that cached copy until the number
changes. Hand-maintained counters drift (the tree had 147, 138 and 130 for the
same file), which is why a deployed CSS fix can still look broken to a visitor.

The token is now the first 8 hex characters of the file's SHA-256, so it changes
whenever the file does and can never drift again.

Usage:
  python3 tools/bump-asset-token.py          # rewrite
  python3 tools/bump-asset-token.py --check  # exit 1 if any page is stale
"""
from __future__ import annotations

import hashlib
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PUBLIC = ROOT / "public"
ASSETS = ("style.css", "site.js", "light.css", "downloads.js", "visits.js", "r1.css", "nethunter.css")

# style.css?v=147 -> style.css?v=<hash>
PATTERNS = [
    (re.compile(r"(%s)\?v=[0-9A-Za-z._-]*" % re.escape(name)), name)
    for name in ASSETS
]


def token_for(path: Path) -> str:
    h = hashlib.sha256(path.read_bytes()).hexdigest()
    return h[:8]


def main() -> int:
    check = "--check" in sys.argv
    tokens = {}
    for name in ASSETS:
        target = PUBLIC / "assets" / name
        if target.is_file():
            tokens[name] = token_for(target)
    if not tokens:
        print("bump-asset-token: no asset files found", file=sys.stderr)
        return 1

    stale: list[Path] = []
    edited = 0
    for page in sorted(PUBLIC.rglob("*.html")):
        text = page.read_text(encoding="utf-8")
        new = text
        for pattern, name in PATTERNS:
            if name in tokens:
                new = pattern.sub(lambda m, n=name: f"{m.group(1)}?v={tokens[n]}", new)
        if new != text:
            if check:
                stale.append(page)
            else:
                page.write_text(new, encoding="utf-8")
                edited += 1

    if check:
        if stale:
            print(f"bump-asset-token: {len(stale)} page(s) carry a stale token", file=sys.stderr)
            for p in stale[:5]:
                print(f"  {p.relative_to(ROOT)}", file=sys.stderr)
            return 1
        print("bump-asset-token: up to date")
        return 0

    print("bump-asset-token: " + ", ".join(f"{n}?v={t}" for n, t in tokens.items())
          + f" — {edited} page(s) rewritten")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
