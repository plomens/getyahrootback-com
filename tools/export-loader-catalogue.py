#!/usr/bin/env python3
"""Publish the EDL programmer catalogue as a small JSON document for apps.

Source of truth: tools/loaders.json (same file that renders /edl and the
/downloads cards). Output: public/assets/edl-loaders.json — read-only by
RootForge's EDL page, never a write-back path.

    python3 tools/export-loader-catalogue.py
    python3 tools/export-loader-catalogue.py --check
"""
from __future__ import annotations

import json
import pathlib
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
MANIFEST = ROOT / "tools" / "loaders.json"
OUT = ROOT / "public" / "assets" / "edl-loaders.json"

FIELDS = ("model", "device", "soc", "soc_name", "root", "root_der_sha384",
          "file", "size", "sha256", "status", "status_text", "note")


def build() -> dict:
    src = json.loads(MANIFEST.read_text(encoding="utf-8"))
    loaders = []
    for row in src.get("loaders", []):
        entry = {k: row[k] for k in FIELDS if k in row}
        entry["url"] = "/downloads/" + row["file"]
        loaders.append(entry)
    return {"schema": 1, "source": "tools/loaders.json", "loaders": loaders}


def main() -> int:
    data = build()
    if "--check" in sys.argv:
        if not OUT.is_file() or json.loads(OUT.read_text()) != data:
            print("edl-loaders.json is stale — run export-loader-catalogue.py")
            return 1
        print("edl-loaders.json up to date")
        return 0
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"wrote {OUT} — {len(data['loaders'])} loaders")
    return 0


if __name__ == "__main__":
    sys.exit(main())
