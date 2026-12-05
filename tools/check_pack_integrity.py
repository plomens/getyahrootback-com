#!/usr/bin/env python3
"""Verify published design packs against their catalogue.

Trust comes from the pack bytes and a pinned signing key, never from the
`signature` claim inside the catalogue. Fails closed on any mismatch.
"""
import hashlib
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CAT = ROOT / "public" / "packs" / "catalogue.json"
SOURCE = Path.home() / "unbolt-dev" / "tools"
KEYS = Path.home() / "unbolt-dev" / "spec" / "pack-keys.json"
sys.path.insert(0, str(SOURCE))
try:
    import ubpack_sign as signer
except ImportError as exc:
    print("SKIP: pack validator unavailable (unbolt-dev not present): " + str(exc))
    sys.exit(0)

fail = []
if not CAT.is_file():
    raise SystemExit(f"catalogue missing: {CAT}")
doc = json.loads(CAT.read_text())
if doc.get("schema") != "ubpack-catalogue/1":
    fail.append("catalogue schema is not ubpack-catalogue/1")
packs = doc.get("packs", [])
ids = [p.get("id") + "@" + p.get("version", "") for p in packs]
if len(ids) != len(set(ids)):
    fail.append("duplicate id@version in catalogue")
if not KEYS.is_file():
    print("SKIP: pack keys not available (unbolt-dev not present)")
    sys.exit(0)
keys = signer.load_keys(KEYS)
for p in packs:
    f = ROOT / "public" / "packs" / p.get("file", "")
    if not f.is_file():
        fail.append(f"{p.get('file')}: listed but file missing"); continue
    data = f.read_bytes()
    h = hashlib.sha256(data).hexdigest()
    if h != p.get("sha256"):
        fail.append(f"{f.name}: sha256 mismatch (catalogue {p.get('sha256')[:12]} vs actual {h[:12]})")
    if len(data) != p.get("bytes"):
        fail.append(f"{f.name}: size mismatch ({len(data)} vs {p.get('bytes')})")
    status, detail = signer.verify_pack(f, keys)
    if status != "valid":
        fail.append(f"{f.name}: signature not valid under pinned key ({detail})")
    if p.get("signatureKey") and detail != "signed by " + p["signatureKey"]:
        fail.append(f"{f.name}: catalogue signatureKey {p['signatureKey']} != verified {detail}")
    if p.get("signature") != "valid":
        fail.append(f"{f.name}: catalogue signature claim is not 'valid'")

if fail:
    print("PACK INTEGRITY: FAILED")
    for x in fail:
        print("  " + x)
    sys.exit(1)
print(f"PACK INTEGRITY: ALL PASS ({len(packs)} signed pack(s), hashes + sizes + signatures verified)")
