#!/usr/bin/env bash
# One gate for generated-artifact drift. Composes the semantic checks, then
# regenerates declared outputs and compares them against the current tree.
set -u
cd "$(dirname "$0")/.." || exit 1

# Pin generated timestamps to the last commit so regeneration is byte-stable.
export SOURCE_DATE_EPOCH="${SOURCE_DATE_EPOCH:-$(git log -1 --format=%ct 2>/dev/null || echo 0)}"

fail=0
run() {
  label=$1; shift
  if "$@" >/tmp/unbolt/drift-${label}.log 2>&1; then
    printf 'PASS %s\n' "$label"
  else
    printf 'FAIL %s\n' "$label"
    tail -8 /tmp/unbolt/drift-${label}.log | sed 's/^/    /'
    fail=1
  fi
}

run version-drift   python3 tools/check-version-drift.py
run site-stage      python3 tools/check_site_stage.py
run assets          python3 tools/check_assets.py
run counters        python3 tools/check-download-counters.py
run content         python3 tools/check-content.py
run pack-integrity  python3 tools/check_pack_integrity.py
run manifest-sig    python3 tools/sign_versions.py --check

OUTS=$(python3 -c 'import json;print(" ".join(json.load(open("tools/generated.json"))))')
python3 - "$OUTS" <<'PY' || fail=1
import hashlib, json, subprocess, sys
from pathlib import Path
outs = sys.argv[1].split()
def body_hash(p):
    if not Path(p).is_file():
        return None
    raw = Path(p).read_bytes()
    if p == "public/assets/versions.json":
        try:
            d = json.loads(raw)
            for k in ("manifestSignature","manifestSigKeyId","manifestSignatureAlg","updated"):
                d.pop(k, None)
            return hashlib.sha256(json.dumps(d, sort_keys=True, separators=(",",":")).encode()).hexdigest()
        except Exception:
            pass
    if p == "public/packs/catalogue.json":
        # ECDSA signatures carry a random nonce; compare the signed content, not the sig.
        try:
            d = json.loads(raw)
            d.pop("sig", None)
            return hashlib.sha256(json.dumps(d, sort_keys=True, separators=(",",":")).encode()).hexdigest()
        except Exception:
            pass
    if p == "public/feed.xml":
        # <updated> tracks the build time; compare the entries, not the stamp.
        text = raw.decode("utf-8", "replace")
        text = "\n".join(l for l in text.splitlines() if "<updated>" not in l)
        return hashlib.sha256(text.encode()).hexdigest()
    return hashlib.sha256(raw).hexdigest()
before = {p: body_hash(p) for p in outs}
# Feed ordering depends on page mtimes; snapshot and restore them so a gate run
# cannot move entries just by touching generated outputs.
mt = {p.as_posix(): p.stat().st_mtime_ns for p in Path("public").rglob("*") if p.is_file()}
cmds = [
    ["python3","tools/build_versions.py"],
    ["python3","tools/sign_versions.py"],
    ["python3","tools/build_feed.py"],
    ["python3","tools/build_search.py"],
    ["python3","tools/build_sitemap.py"],
    ["python3","tools/build_pack_catalogue.py"],
    ["python3","scripts/build-downloads.py"],
    ["python3","tools/bump-asset-token.py"],
]
import os
for c in cmds:
    r = subprocess.run(c, stdout=subprocess.DEVNULL, stderr=subprocess.STDOUT)
    if r.returncode: print("FAIL regenerate", " ".join(c)); sys.exit(1)
# downloads SHA256SUMS is rebuilt separately from the files
r = subprocess.run(["python3","-c",
  "from pathlib import Path;import hashlib;p=Path('public/downloads');"
  "f=[x for x in p.iterdir() if x.is_file() and x.name!='SHA256SUMS.txt' and x.suffix.lower() not in ('.html','.htm')];"
  "(p/'SHA256SUMS.txt').write_text('\\n'.join(hashlib.sha256(x.read_bytes()).hexdigest()+'  '+x.name for x in sorted(f,key=lambda y:y.name))+'\\n')"],
  stdout=subprocess.DEVNULL, stderr=subprocess.STDOUT)
if r.returncode: print("FAIL regenerate SHA256SUMS"); sys.exit(1)
for rel, ns in mt.items():
    try: Path(rel).utime(ns=ns)
    except Exception: pass
# Rebuild the mtime-dependent outputs after restoring mtimes.
for c in (["python3","tools/build_feed.py"], ["python3","tools/build_search.py"]):
    subprocess.run(c, stdout=subprocess.DEVNULL, stderr=subprocess.STDOUT)
after = {p: body_hash(p) for p in outs}
drift = [p for p in outs if before[p] != after[p]]
if drift:
    print("DRIFT: regeneration changed:"); [print("  "+p) for p in drift]; sys.exit(1)
print("regeneration: ALL PASS (no drift)")
PY

if [ "$fail" -ne 0 ]; then
  echo "CHECK-DRIFT: FAILED"
  exit 1
fi
echo "CHECK-DRIFT: ALL PASS"
