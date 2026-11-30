#!/usr/bin/env bash
# Seed the download counters with counts from before the counter shipped.
#
# The live numbers come from the Durable Object. Anything recorded before
# 2026-11-04 has to be supplied by hand; it is added on top, so the site shows
# (history + counted live) and you can correct history at any time without a
# redeploy.
#
# Usage:
#   tools/seed-downloads.sh                       # show what is stored now
#   tools/seed-downloads.sh file.json             # replace the whole base map
#   tools/seed-downloads.sh --set NAME=COUNT ...  # update individual files
#   tools/seed-downloads.sh --clear               # back to live-only counts
#
# file.json format: {"UnboltHome-0.19.5-release.apk": 356, "...": 12}
set -euo pipefail

NS="b9949d1e7c2448f0a178d426000bd9b8"
KEY="downloads:base"
cd "$(dirname "$0")/.."

get_base() {
  npx --no-install wrangler kv key get "$KEY" --namespace-id "$NS" --remote 2>/dev/null || echo '{}'
}

if [[ "${1:-}" == "--clear" ]]; then
  echo '{}' > /tmp/unbolt-build/downloads-base.json
  npx --no-install wrangler kv key put "$KEY" --path /tmp/unbolt-build/downloads-base.json --namespace-id "$NS" --remote
  echo "cleared — counters now show live-only numbers"
  exit 0
fi

if [[ "${1:-}" == "--set" ]]; then
  shift
  base="$(get_base)"
  python3 - "$base" "$@" <<'PY'
import json, sys
base = json.loads(sys.argv[1] or "{}")
for pair in sys.argv[2:]:
    name, _, count = pair.partition("=")
    if not name or not count.isdigit():
        sys.exit(f"bad pair: {pair!r} (expected NAME=COUNT)")
    base[name] = int(count)
print(json.dumps(base, indent=2))
PY
  python3 - "$base" "$@" > /tmp/unbolt-build/downloads-base.json <<'PY'
import json, sys
base = json.loads(sys.argv[1] or "{}")
for pair in sys.argv[2:]:
    name, _, count = pair.partition("=")
    base[name] = int(count)
print(json.dumps(base, indent=2))
PY
  npx --no-install wrangler kv key put "$KEY" --path /tmp/unbolt-build/downloads-base.json --namespace-id "$NS" --remote
  echo "updated: $(cat /tmp/unbolt-build/downloads-base.json | tr -d '\n ')"
  exit 0
fi

if [[ $# -ge 1 ]]; then
  python3 -c "import json,sys; json.load(open(sys.argv[1]))" "$1"
  npx --no-install wrangler kv key put "$KEY" --path "$1" --namespace-id "$NS" --remote
  echo "base map replaced from $1"
  exit 0
fi

echo "current base map:"
get_base
echo
echo "live + base is served at https://www.getyahrootback.com/__downloads__"
