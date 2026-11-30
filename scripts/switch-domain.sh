#!/usr/bin/env bash
# Switch the site + app constants from the old host to a new one.
#
#   ./scripts/switch-domain.sh getyahrootback.com [--dry-run]
#
# Run from a clean tree. Review the diff before deploying. App binaries must be
# rebuilt after this because SITE_BASE / updater URLs are compiled in.
set -euo pipefail

NEW=""
DRY=0
for a in "$@"; do
  case "$a" in
    --dry-run) DRY=1 ;;
    -*) echo "unknown flag: $a" >&2; exit 2 ;;
    *) NEW="$a" ;;
  esac
done
[ -n "$NEW" ] || { echo "usage: switch-domain.sh new.example.com [--dry-run]" >&2; exit 2; }

OLD="getyahrootback.admindashboard.dev"
[ "$NEW" = "$OLD" ] && { echo "already on $OLD"; exit 0; }

cd "$(dirname "$0")/.."

if [ "$DRY" = 1 ]; then
  echo "== DRY RUN — no files will be written =="
fi

rewrite() {
  local f="$1"
  echo "  $f"
  [ "$DRY" = 1 ] || sed -i "s/${OLD}/${NEW}/g" "$f"
}

echo "== site files"
grep -rl --include='*.html' --include='*.js' --include='*.json' --include='*.xml' --include='*.css' "$OLD" public src tools 2>/dev/null \
  | while read -r f; do rewrite "$f"; done

echo "== RootForge"
grep -rl --include='*.py' "$OLD" "$HOME/UnboltLauncher/rootforge-ux" 2>/dev/null \
  | while read -r f; do rewrite "$f"; done

echo "== Unbolt Hub"
HUB="$HOME/UnboltHub/app/build.gradle.kts"
if [ -f "$HUB" ] && grep -q "https://${OLD}" "$HUB"; then
  echo "  $HUB"
  [ "$DRY" = 1 ] || sed -i "s|https://${OLD}|https://${NEW}|g" "$HUB"
  grep -n "SITE_BASE" "$HUB" || true
fi

if [ "$DRY" = 1 ]; then VERB="Would update"; else VERB="Updated"; fi

cat <<EOF

${VERB} to ${NEW}. Still to do:
  1. Cloudflare: add ${NEW} + www.${NEW} as Workers Custom Domains on the getyahrootback worker.
  2. 301 ${OLD} -> ${NEW} at the edge for at least a year (worker host check).
  3. Rebuild RootForge (updater URL) and Hub (SITE_BASE), bump versions.
  4. Re-run tools/build_versions.py and deploy.
  5. Search Console: resubmit the sitemap, watch for 404s.
  6. Run scripts/verify-domain-migration.sh ${NEW} after the deploy.
EOF
