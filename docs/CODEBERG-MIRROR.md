# Codeberg mirror — done (2026-10-30)

All six repositories are live at <https://codeberg.org/getbacktoyahroots> and the downloads page
links their archive tarballs. The token used for the push was not written to disk; rotate it in
Codeberg settings if it was shared anywhere else.

## Original setup notes

GitHub (`github.com/plomens`) is in an automated spam review. Source is still available from the site
(`/downloads/src/*.tar.gz`, linked on every card), but the git history should live somewhere public.

This needs **your** Codeberg access token; the agent cannot create repos on your account.

When you have the token, run `CB_TOKEN=... ./scripts/mirror-codeberg.sh`. The six local repos are
already initialised and committed (see below).

## 1. Create the org and repos

Create `codeberg.org/getbacktoyahroots` (or reuse an existing org), then run:

```bash
export CB_TOKEN='<paste token>'
export CB_USER='getbacktoyahroots'
export CB_HOST='codeberg.org'

for spec in \
  "orbit|GPL-3.0 Samsung firmware downloader and Odin flash utility." \
  "rootforge|GPL-3.0 Android ADB device profiler, GKI/KernelSU-Next/Magisk image matcher, unlock workflow." \
  "polyqon|GPL-3.0 Samsung One UI theming app and LSPosed module." \
  "unbolt-hub|GPL-3.0 companion manager and module installer for the Unbolt ecosystem." \
  "sm-f956b-research|Galaxy Z Fold 6 abl.elf UEFI analysis and CVE-2026-43499 research." \
  "getyahrootback-web|Source code and open device database for the website."
do
  name="${spec%%|*}"; desc="${spec#*|}"
  curl -s -X POST "https://${CB_HOST}/api/v1/user/repos" \
    -H "Authorization: token ${CB_TOKEN}" -H "Content-Type: application/json" \
    -d "{\"name\":\"${name}\",\"description\":\"${desc}\",\"private\":false,\"auto_init\":false,\"license\":\"GPL-3.0-only\"}"
  echo
done
```

## 2. Push each tree (or use the script)

The projects are not all git repos yet. Initialise one in each, commit, add the remote, push:

```bash
push_repo() {
  local dir="$1" name="$2" tag="$3"
  cd "$dir"
  [ -d .git ] || git init -q
  git add -A
  git -c user.name="Unbolt Lab" -c user.email="getbackyahroots@gmail.com" commit -qm "$name $tag" || true
  git tag -f "$tag"
  git remote remove codeberg 2>/dev/null || true
  git remote add codeberg "https://codeberg.org/getbacktoyahroots/${name}.git"
  git push codeberg --all
  git push codeberg --tags
}

push_repo ~/UnboltLauncher/rootforge-ux rootforge v2.4.2
push_repo ~/polyqon-web polyqon v0.2.17
push_repo ~/UnboltHub unbolt-hub v0.6.0
push_repo ~/site-deploy getyahrootback-web 2026-10-29
# Orbit: source lives in the 2.1.2 deb (usr/lib/orbit); extract it first.
# Launcher: ~/UnboltLauncher/lawnchair-16-dev (Apache-2.0, 246 MB tree).
```

## 3. Swap the source links (optional)

Once the repos exist, add `codeberg.org/getbacktoyahroots/<repo>` links to the downloads banner and
keep the `/downloads/src/*.tar.gz` links as the immutable archives. Do not link a repo before it exists.

## Current source archives (already live)

| Project | Archive |
|---|---|
| Orbit 2.1.2 | `/downloads/src/orbit-2.1.2-src.tar.gz` |
| RootForge 2.4.2 | `/downloads/src/rootforge-2.4.2-src.tar.gz` |
| PolyQon 0.2.17 (app + module) | `/downloads/src/polyqon-0.2.17-src.tar.gz` |
| Unbolt Hub 0.6.0 | `/downloads/src/unbolt-hub-0.6.0-src.tar.gz` |
| Site | `/downloads/src/getyahrootback-web-2026-10-29-src.tar.gz` |
| Unbolt Home 0.12 | `codeberg.org/getbacktoyahroots/unbolt-home/archive/v0.12.tar.gz` |
| Research | `/downloads/src/sm-f956b-research-2026-10-src.tar.gz` |
