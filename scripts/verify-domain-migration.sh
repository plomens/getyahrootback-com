#!/usr/bin/env bash
# Verify a domain migration after deploy.
#   ./scripts/verify-domain-migration.sh getyahrootback.com [old.example.com]
set -uo pipefail
NEW="${1:?usage: verify-domain-migration.sh new.example.com [old.example.com]}"
OLD="${2:-getyahrootback.admindashboard.dev}"
fail=0

code() { curl -s -o /dev/null -w "%{http_code}" -m 20 -L "$1"; }
redir() { curl -s -o /dev/null -w "%{redirect_url}" -m 20 "$1"; }

echo "== $NEW"
c=$(code "https://$NEW/"); echo "  apex: $c"; [ "$c" = "200" ] || fail=1

echo "== www.$NEW"
c=$(code "https://www.$NEW/"); r=$(redir "https://www.$NEW/")
echo "  status: $c -> $r"
{ [ "$c" = "301" ] && [ "$r" = "https://$NEW/" ]; } || fail=1

echo "== old host $OLD"
c=$(code "https://$OLD/"); r=$(redir "https://$OLD/")
echo "  status: $c -> $r"
{ [ "$c" = "301" ] && [[ "$r" == https://$NEW* ]]; } || fail=1

echo "== sitemap"
map=$(curl -s -m 20 "https://$NEW/sitemap.xml" | grep -oE '<loc>[^<]+' | sed 's/<loc>//')
n=$(printf '%s\n' "$map" | grep -c . || true)
echo "  urls: $n"
bad=0
printf '%s\n' "$map" | xargs -P 10 -I{} sh -c 'c=$(curl -s -o /dev/null -w "%{http_code}" -m 20 -L "{}"); [ "$c" != "200" ] && echo "  BAD $c {}"' | tee /tmp/verify-bad.txt | head -10
[ -s /tmp/verify-bad.txt ] && bad=1
[ "$bad" = 0 ] && echo "  all 200" || fail=1

echo "== canonical"
can=$(curl -s -m 20 "https://$NEW/" | grep -oE '<link rel="canonical" href="[^"]+' | sed 's/.*href="//')
echo "  $can"
[[ "$can" == https://$NEW* ]] || fail=1

echo "== local old-host leftovers (public/ + src/)"
left=$(grep -rl "$OLD" public src 2>/dev/null | grep -v "sitemap.xml" | head -5)
[ -z "$left" ] && echo "  none" || { echo "$left"; fail=1; }

echo
[ "$fail" = 0 ] && echo "PASS" || echo "FAIL"
exit "$fail"
