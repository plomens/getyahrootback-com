#!/usr/bin/env python3
"""Write public/site-version.txt: a cheap change stamp for the published site.

Hub uses it to know whether its bundled copy is older than the live site:

    files=<n> hash=<sha256 of the sorted "path sha256" map>

The file is generated from everything else under public/, so any page, asset or
download changing moves the hash. It excludes itself and hidden dotfiles.
"""
from __future__ import annotations

import hashlib
import pathlib
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
PUBLIC = ROOT / "public"
OUT = PUBLIC / "site-version.txt"
SKIP = {OUT.name}


def main() -> int:
    entries = []
    for p in sorted(PUBLIC.rglob("*")):
        if not p.is_file():
            continue
        rel = p.relative_to(PUBLIC).as_posix()
        if rel in SKIP or p.name.startswith("."):
            continue
        h = hashlib.sha256(p.read_bytes()).hexdigest()
        entries.append(f"{rel} {h}")
    digest = hashlib.sha256("\n".join(entries).encode()).hexdigest()
    OUT.write_text(f"files={len(entries)} hash={digest}\n", encoding="utf-8")
    print(f"site-version: {len(entries)} files, hash {digest[:16]}… -> {OUT.relative_to(ROOT)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
