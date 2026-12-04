#!/usr/bin/env python3
"""Stage gate: the published manifest must agree with versions.meta.json, and
every artifact the manifest advertises must exist on disk with a matching hash.

Expectations are read from the manifest's own source of truth (versions.meta.json),
never hardcoded, so this gate stays in sync with new builds automatically."""
import hashlib, json, sys
from pathlib import Path

SITE = Path(__file__).resolve().parent.parent
META = SITE / "tools" / "versions.meta.json"
MAN = SITE / "public" / "assets" / "versions.json"

meta = json.loads(META.read_text())
man = json.loads(MAN.read_text())

fails = []
for key, spec in meta["tools"].items():
    got = man["tools"].get(key, {}).get("version")
    want = spec.get("version")
    if got != want:
        fails.append(f"{key}: manifest {got!r} != meta {want!r}")
    print(("PASS " if got == want else "FAIL ") + f"{key} {got}")

for key, t in man["tools"].items():
    for attr in ("apk", "deb", "exe"):
        f = t.get(attr)
        path = None
        if isinstance(f, dict):
            path = f.get("file")
        elif isinstance(f, str):
            path = f
        if not path:
            continue
        p = SITE / "public" / path.lstrip("/")
        if not p.exists():
            fails.append(f"{key}.{attr} missing {path}")
            print("FAIL", key, attr, path, "missing")
            continue
        h = hashlib.sha256(p.read_bytes()).hexdigest()
        want = f.get("sha256") if isinstance(f, dict) else None
        if want and want != h:
            fails.append(f"{key}.{attr} hash mismatch {path}")
            print("FAIL", key, attr, path, "hash mismatch")
        else:
            print("PASS", key, attr, path)

# artifact referenced by meta but not by manifest is a drift signal
for key, spec in meta["tools"].items():
    for attr in ("apk", "deb", "exe"):
        if spec.get(attr) and not man["tools"].get(key, {}).get(attr):
            fails.append(f"{key}.{attr} present in meta but absent from manifest")
            print("FAIL", key, attr, "missing from manifest")

print("manifest files:", "ALL PASS" if not fails else "FAILED")
for x in fails[:10]:
    print(" ", x)
sys.exit(1 if fails else 0)
