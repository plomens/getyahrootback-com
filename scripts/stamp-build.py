#!/usr/bin/env python3
"""Write public/build.json with a content hash of the deploy tree.

The stamp is what post-deploy verification compares against, so an edge that
serves an older page can never pass silently again.
"""
from __future__ import annotations

import hashlib
import json
import pathlib
import sys


def main() -> int:
    root = pathlib.Path(__file__).resolve().parent.parent
    public = root / "public"
    index = public / "index.html"
    if not index.is_file():
        print(f"missing {index}", file=sys.stderr)
        return 1
    h = hashlib.sha256(index.read_bytes()).hexdigest()
    out = public / "build.json"
    out.write_text(json.dumps({"sha256": h, "source": "public/index.html"}, indent=1) + "\n")
    print(h)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
