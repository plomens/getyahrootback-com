#!/usr/bin/env bash
# Mirror the Unbolt source trees to Codeberg.
#
#   CB_TOKEN=... ./scripts/mirror-codeberg.sh
#
# Optional: CB_USER (default getbacktoyahroots), CB_HOST (default codeberg.org).
# Repos are created if they do not exist; existing repos are pushed to.
set -euo pipefail

: "${CB_TOKEN:=$(cat "$HOME/.config/codeberg/token" 2>/dev/null || true)}"
: "${CB_TOKEN:?set CB_TOKEN to a Codeberg access token with repo scope}"
CB_USER="${CB_USER:-getbacktoyahroots}"
CB_HOST="${CB_HOST:-codeberg.org}"
API="https://${CB_HOST}/api/v1"

create_repo() {
  local name="$1" desc="$2"
  local code
  code=$(curl -s -o /tmp/cb-create.json -w '%{http_code}' -X POST "${API}/user/repos" \
    -H "Authorization: token ${CB_TOKEN}" -H "Content-Type: application/json" \
    -d "{\"name\":\"${name}\",\"description\":\"${desc}\",\"private\":false,\"auto_init\":false,\"license\":\"GPL-3.0-only\"}")
  case "$code" in
    201) echo "created ${CB_USER}/${name}" ;;
    409) echo "exists  ${CB_USER}/${name}" ;;
    *) echo "create ${name}: HTTP ${code}"; head -c 300 /tmp/cb-create.json; echo ;;
  esac
}

push_repo() {
  local dir="$1" name="$2" tag="$3"
  [ -d "$dir/.git" ] || { echo "skip ${name}: no git repo at ${dir}"; return; }
  git -C "$dir" remote remove codeberg 2>/dev/null || true
  git -C "$dir" remote add codeberg "https://${CB_HOST}/${CB_USER}/${name}.git"
  echo "push ${name} ${tag}"
  git -C "$dir" push codeberg --all
  git -C "$dir" push codeberg --tags
}

create_repo orbit "GPL-3.0 Samsung firmware downloader and Odin flash utility."
create_repo rootforge "GPL-3.0 Android ADB device profiler, GKI/KernelSU-Next/Magisk image matcher."
create_repo polyqon "GPL-3.0 Samsung One UI theming app and LSPosed module."
create_repo polyqon-xposed "GPL-3.0 LSPosed module for PolyQon."
create_repo unbolt-hub "GPL-3.0 companion manager and module installer for the Unbolt ecosystem."
create_repo sm-f956b-research "Galaxy Z Fold 6 abl.elf UEFI analysis and CVE-2026-43499 research."
create_repo unbolt-home "Unbolt Home launcher source — GPL-3.0 fork of the upstream open-source launcher."
create_repo getyahrootback-web "Source code and open device database for the website."

push_repo "$HOME/orbit-src" orbit v2.1.4
push_repo "$HOME/UnboltLauncher/rootforge-ux" rootforge v2.4.8
push_repo "$HOME/polyqon-web" polyqon v0.2.24
push_repo "$HOME/UnboltHub" unbolt-hub v0.6.7
push_repo "$HOME/sm-f956b-research" sm-f956b-research 2026-10
push_repo "$HOME/unbolt-home-src" unbolt-home v0.14.2
push_repo "$HOME/polyqon-xposed-build" polyqon-xposed v0.3.5
push_repo "$HOME/site-deploy" getyahrootback-web 2026-10-31c

echo
echo "done. Add the org link to the downloads banner once the repos are public:"
echo "  https://${CB_HOST}/${CB_USER}"
