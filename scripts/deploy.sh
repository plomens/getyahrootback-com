#!/usr/bin/env bash
# Deploy the site and make the cache irrelevant.
#
# 1. Content-hash the stylesheets and rewrite ?v= on every page, so a change is
#    a new URL and no browser or CDN can serve the old one.
# 2. wrangler deploy.
# 3. Purge the Cloudflare cache with the deploy token from ~/.config/unbolt/cf.env
#    (CF_ZONE_ID + CF_API_TOKEN_DEPLOY). Missing credentials are stated, not faked.
set -euo pipefail
cd "$(dirname "$0")/.."

# Credentials live outside the repo, mode 600.
CF_ENV="${CF_ENV:-$HOME/.config/unbolt/cf.env}"
if [ -f "$CF_ENV" ]; then
  set -a
  # shellcheck disable=SC1090
  . "$CF_ENV"
  set +a
fi
: "${CF_API_TOKEN:=${CF_API_TOKEN_DEPLOY:-}}"

HASH=$(cat public/assets/style.css public/assets/perf.css | sha256sum | cut -c1-10)
python3 - "$HASH" <<'PY'
import pathlib, re, sys
h = sys.argv[1]
n = 0
for p in pathlib.Path('public').rglob('*.html'):
    s = p.read_text(errors='ignore')
    s2 = re.sub(r'(assets/(?:style|perf)\.css)\?v=[^"\']*', r'\1?v=' + h, s)
    if s2 != s:
        p.write_text(s2); n += 1
print("re-versioned %d pages at v=%s" % (n, h))
PY

# Build-sync gates: the manifest must match the staged builds, and every page that
# claims a CURRENT version (homepage, About table, tool pages) must match the manifest
# and every local download link must exist. Run before anything is deployed.
python3 tools/check_site_stage.py
python3 tools/check-version-drift.py

python3 tools/check-content.py

STAMP=$(python3 scripts/stamp-build.py)
echo "build stamp: $STAMP"

npx --yes wrangler@4.151.1 deploy

# Purge PAGES ONLY — never `purge_everything`.
# The visit/download counters (`/__counter__`, `/__downloads__`), the `__*` probes and
# `/api/*` are no-store responses backed by a Durable Object; the daily visit numbers and
# download counts live there, not in the cache. A blanket purge is the only thing that
# could even scrape against them, so it is banned: this list is built from the site's own
# HTML files and re-checked against a blocklist before any API call is made.
if [ -n "${CF_API_TOKEN:-}" ] && [ -n "${CF_ZONE_ID:-}" ]; then
  set +e
  python3 - "${CF_ZONE_ID}" "${CF_API_TOKEN}" "${1:-}" <<'PY'
import json
import pathlib
import sys
import urllib.request

zone, token, mode = sys.argv[1], sys.argv[2], sys.argv[3]
base = "https://www.getyahrootback.com"
urls = []
for p in sorted(pathlib.Path("public").rglob("index.html")):
    rel = p.relative_to("public").parent.as_posix()
    urls.append(base + ("/" if rel == "." else "/" + rel + "/"))
for p in sorted(pathlib.Path("public").glob("*.html")):
    if p.name != "index.html":
        urls.append(base + "/" + p.name)
# Small non-hashed assets (versions.json is read by the in-app updaters) have no ?v=,
# so they need an explicit purge or a deploy can leave the old copy at the edge.
for pattern in ("*.json", "*.js"):
    for p in sorted(pathlib.Path("public/assets").glob(pattern)):
        urls.append(base + "/assets/" + p.name)
urls.append(base + "/build.json")
# Hard blocklist: statistics, probes and API responses must never be purged.
blocked = ("/__", "/api/")
unsafe = [u for u in urls if any(b in u for b in blocked)]
urls = [u for u in urls if u not in unsafe]
if unsafe:
    print(f"refused {len(unsafe)} statistics/API URL(s); they are never purged")
print(f"purging {len(urls)} page URL(s) (statistics endpoints excluded)")
if mode == "--purge-dry-run":
    sys.exit(0)

failed = 0
for i in range(0, len(urls), 30):
    batch = urls[i:i + 30]
    body = json.dumps({"files": batch}).encode()
    req = urllib.request.Request(
        f"https://api.cloudflare.com/client/v4/zones/{zone}/purge_cache",
        data=body,
        headers={"Authorization": f"Bearer {token}", "Content-Type": "application/json"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            d = json.load(r)
        ok = d.get("success")
        print(f"batch {i // 30 + 1}: success={ok} errors={d.get('errors')}")
        if not ok:
            failed += 1
    except Exception as exc:  # noqa: BLE001 — report, never fake success
        print(f"batch {i // 30 + 1}: FAILED {exc}")
        failed += 1
sys.exit(1 if failed else 0)
PY
  PURGE_RC=$?
  set -e
  echo "purge result: $PURGE_RC (0 = every batch succeeded)"
  [ "$PURGE_RC" -eq 0 ] || exit "$PURGE_RC"
else
  echo "note: no CF_API_TOKEN_DEPLOY / CF_ZONE_ID in $CF_ENV, so the edge cache was not purged."
  echo "      HTML already revalidates (public/_headers) and assets are content-hashed."
fi

# --- post-deploy truth check ------------------------------------------------
# The edge must serve this exact build, not an older cached page. A mismatch
# fails the deploy loudly instead of leaving a stale site in place.
SITE="https://www.getyahrootback.com"
CB="cb=$(date +%s)"
LIVE=$(curl -fsS --max-time 20 "$SITE/build.json?$CB" | python3 -c 'import json,sys;print(json.load(sys.stdin).get("sha256",""))')
if [ "$LIVE" != "$STAMP" ]; then
  echo "DRIFT: live build.json=$LIVE tree=$STAMP" >&2
  exit 1
fi
HOME_HTML=$(curl -fsS --max-time 20 "$SITE/?$CB")
if ! grep -q 'Unbolt One' <<<"$HOME_HTML"; then
  echo "DRIFT: live home is not the Unbolt One release" >&2
  exit 1
fi
echo "post-deploy check: live matches tree ($STAMP)"
