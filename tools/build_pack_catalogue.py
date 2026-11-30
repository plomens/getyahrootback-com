#!/usr/bin/env python3
"""Build public/packs/catalogue.json from the signed packs on the site.

Every pack is checked before it is listed: schema ubpack/1, a valid signature from a key this
build trusts, and a hash/size computed from the file itself (never copied from the filename).
A bad pack is skipped with a warning rather than published as if it were fine.

The validator is shared with the studio app at ~/unbolt-dev/tools/ubpack_sign.py so a pack that
passes here is the same pack the phone will accept.
"""

from __future__ import annotations

import datetime as dt
import hashlib
import json
import sys
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PACKS = ROOT / "public" / "packs"
OUT = PACKS / "catalogue.json"
SOURCE = Path.home() / "unbolt-dev" / "tools"
KEYS = Path.home() / "unbolt-dev" / "spec" / "pack-keys.json"

sys.path.insert(0, str(SOURCE))
try:
    import ubpack_sign as signer
except ImportError as exc:  # pragma: no cover - deploy-time guard
    raise SystemExit(f"cannot load the shared pack validator from {SOURCE}: {exc}") from exc


def describe(pack: Path) -> dict | None:
    try:
        with zipfile.ZipFile(pack) as zf:
            manifest = json.loads(zf.read("manifest.json").decode("utf-8"))
    except Exception as exc:
        print(f"skip    {pack.name}: no readable manifest ({exc})")
        return None
    if manifest.get("schema") != "ubpack/1":
        print(f"skip    {pack.name}: schema is not ubpack/1")
        return None

    status, detail = signer.verify_pack(pack, signer.load_keys(KEYS))
    if status == "invalid":
        print(f"skip    {pack.name}: {detail}")
        return None
    # unsigned local packs are fine in a folder, but never in the public catalogue: the whole
    # point of the website list is that the reader can tell who published a file.
    if status != "valid":
        print(f"skip    {pack.name}: not signed by a trusted key ({detail})")
        return None

    data = pack.read_bytes()
    return {
        "id": manifest.get("id", ""),
        "name": manifest.get("name", pack.stem),
        "version": manifest.get("version", ""),
        "author": manifest.get("author", ""),
        "file": pack.name,
        "sha256": hashlib.sha256(data).hexdigest(),
        "bytes": len(data),
        "signature": status,
        "signatureKey": detail.removeprefix("signed by "),
    }


def main() -> int:
    if not PACKS.is_dir():
        print(f"no packs directory at {PACKS}")
        return 0
    entries = []
    for pack in sorted(PACKS.glob("*.ubpack")):
        entry = describe(pack)
        if entry:
            entries.append(entry)
            print(f"list    {pack.name} — {entry['id']} {entry['version']} ({entry['bytes']} B)")

    # One id+version may only be listed once; newest file wins.
    best: dict[tuple[str, str], dict] = {}
    for entry in entries:
        key = (entry["id"], entry["version"])
        if key not in best or entry["bytes"] > best[key]["bytes"]:
            best[key] = entry
    entries = sorted(best.values(), key=lambda e: e["name"].lower())

    doc = {
        "schema": "ubpack-catalogue/1",
        "updated": dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "packs": entries,
    }
    OUT.write_text(json.dumps(doc, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"wrote   {OUT} ({len(entries)} pack(s))")
    return 0


if __name__ == "__main__":
    sys.exit(main())
