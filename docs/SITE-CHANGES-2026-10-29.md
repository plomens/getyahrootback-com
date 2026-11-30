# Site changes — 2026-10-29

**Repo:** `/home/plomens/site-deploy`
**Live:** https://getyahrootback.admindashboard.dev
**Worker:** `getyahrootback` (Workers + static assets, KV binding `VISITS`)
**Scope:** downloads page rebuild, about page rebuild, Android tab reorder, new screenshots,
versions-manifest plumbing, deploy + verification. No launcher APK was built, uploaded, linked or
deployed.

> **Version note (02:04 AEDT):** while this work was in progress the PolyQon owner shipped
> **0.2.14** (app) and **0.3.3** (Xposed module) and removed 0.2.13/0.3.2 from KV (both now 404).
> The downloads page and manifest were updated to the new artifacts and their hashes were verified
> against the live files — see §1 and §5. The 0.2.13/0.3.2 numbers in the original brief are
> superseded; nothing regressed.

---

## 1. `/downloads/` — rebuilt

Old page was four long `.tool-card` blocks whose version strings were patched at request time by
`replaceAll()` surgery in `src/index.js` (the cause of the audit's blocker B-2). The page is now
static, correct, and grouped.

New structure:

1. **Hero** — `Free, open-source tools. GPL-3.0. No ads, no telemetry.` + one-line context +
   four fact chips (`GPL-3.0 source`, `no account`, `no trackers`, `hash on every file`).
2. **Install help** — collapsed `<details>` with APK sideload / `.deb` / Windows instructions.
3. **Featured build** — Unbolt Home card, badge **in progress**, 0.10 internal build, explicitly
   *no download link* (“No download link — in progress.”). Links: *Read the build* →
   `/tools/unbolt-home/`, *Follow the log* → `/#log`.
4. **`// android`** — PolyQon and Unbolt Hub cards.
5. **`// desktop`** — RootForge and Orbit cards.
6. **`// what runs where`** — compact compatibility table with per-platform version links
   (replaces the four `compat-card`s).
7. Cloud-testing note retained.

Every card has: name, version/status badge, one-line description, 3 feature chips, screenshot
thumbnail (click → lightbox), platform/size/MD5 meta block, primary + secondary button and a small
docs/release-notes link. Card bodies are flex columns with `margin-top:auto` on the CTA row, and the
screenshot frame has a fixed aspect ratio, so cards in a row are the same height and their CTA rows
line up.

Versions / artifacts on the page (all verified against the live files, MD5 checked):

| tool | version | artifact | size | md5 |
|---|---|---|---|---|
| RootForge | 2.4.0 | `/downloads/rootforge_2.4.0_all.deb` (KV) | 3,866,414 | `04c3b50a2b629e584bff486ae3454cc2` |
| PolyQon app | 0.2.14 | `/downloads/polyqon-app-0.2.14.apk` (KV) | 157,289 | `49b980430303ffb3daf5eae8e54b7a3e` |
| PolyQon module | 0.3.3 | `/downloads/polyqon-xposed-0.3.3.apk` (KV) | 95,351 | `9b16130d81dbe15a604c347ed15fc456` |
| Unbolt Hub | 0.5.0 | `/downloads/UnboltHub-0.5.apk` (KV) | 5,960,085 | `210c10e7a6bd0f716db5e9795b241ec8` |
| Orbit | 2.1.2 | `/downloads/orbit-fusclient_2.1.2_all.deb` | 905,954 | `3df197a777deeea35cb1e9867b7cc237` |
| Hub desktop | 0.4.2 | `/downloads/unbolt-hub_0.4.2_all.deb` | 149,678 | `666cfbc74f572b9af28de26c86208396` |
| PolyQon desktop | 0.2.1 | `/downloads/polyqon_0.2.1_all.deb` | 122,334 | `6716a9b24f0b6fc1ff86267ba056e5b4` |

Windows `.exe` builds are still the older R2 artifacts and are labelled with their real versions
(RootForge 2.1.2, Hub 0.4.1, PolyQon 0.2.1, Orbit 2.1.2) — no 2.4.0/0.5.0 claim on a 2.1.2 file.

New CSS lives at the end of `public/assets/style.css` under
`/* downloads */` (`.dl-hero`, `.dl-grid`, `.dl-card`, `.dl-shot-frame`, `.dl-chips`, `.dl-meta`,
`.dl-cta`, `.dl-feature`, per-card `--acc` accent). No JS added; the existing
`assets/lightbox.js` is reused via `a.tool-shot-link`.

### Worker changes (`src/index.js`)

- Removed the `if (path.startsWith("downloads"))` `replaceAll()` block (version-string surgery).
- Removed the now-unused `UNBOLT_HOME_CARD` literal that was injected into the page.
- Removed the hard-coded `VERSIONS_JSON` literal and its `/assets/versions.json` override; the
  generated `public/assets/versions.json` is now the single source of truth (it is uploaded with
  the assets).
- `style.css` cache-buster bumped `v=40` → `v=41`.

---

## 2. `/about/` — rebuilt

Substantial, concrete page (was ~5 short sections). New section nav (`#what`, `#tools`,
`#principles`, `#testing`, `#lab`, `#timeline`, `#contact`, `#feedback`):

- **What Unbolt is** — independent research lab, not a store; why the Fold 6 started it; 270 devices
  / 16 brands; free + GPL-3.0, no accounts/tiers.
- **The tools** — table: Orbit, RootForge, PolyQon, Unbolt Hub, Unbolt Home with current versions
  and links.
- **Principles** — own-device only (donor phone is read-only), GPL-3.0/open source, no telemetry
  (names the only three outbound calls), no ads/no paywall, plus an explicit “what we are not”.
- **How we test** — six numbered steps: real hardware first, risk + recovery before action, verify
  the claim with device evidence, second device for reads only, cloud coverage (TestingBot
  13–17 / Samsung RTL One UI 9), publish size + MD5 in `versions.json`.
- **The device lab** — table (primary SM-F956B bit 4, read-only bit-2 donor, Linux workstation) and
  the short version of the OEM-unlock finding, linking `/evidence/` and `/status/`.
- **Timeline** — 2026-10 (reference published), 2026-10-26 (first tools), 2026-10-28 (OEM-unlock row
  restored / gate still closed), 2026-10-29 (tool refresh), next (Unbolt Home).
- **Contact & community** — email, live status, community page, device submission + the existing
  feedback form (`/api/feedback`) unchanged.

No marketing claims were added beyond what the site already states; no launcher download.

---

## 3. `/evidence/` — Android first

The whole `#brands` block (Samsung + Other brands, 12,886 chars) was cut from between the Android
chain and the gates, and re-inserted after the glossary, before `#explore` / `#artifacts`.

Section order now:

`#standard` → `#gates` → `#os` → `#parts` → `#vb` → `#updates` → `#vendors` → `#evidence` →
`#testlab` → `#tools` → `#glossary` → `#brands` → `#samsung` → `#others` → `#explore` → `#artifacts`

Tab order now matches:

`Android Chain, Gates, OS Layers, Partitions, Verified Boot, Updates, Vendors, Evidence, Tools,
Glossary, Samsung, Other Brands`

Also:

- The scope paragraph was reworded to say the brand chains come *after* the Android reference
  sections (it used to say “underneath”).
- Tab hrefs changed from `index.html#anchor` to `#anchor`. The old form hit Cloudflare's
  `auto-trailing-slash` 307 (`/evidence/index.html` → `/evidence/`), which **drops the fragment**, so
  the tabs did not scroll. Pure fragments now scroll directly. All 16 ids still resolve; no
  duplicates.
- `style.css?v=41` on the page.

---

## 4. Screenshots

Sources → outputs in `public/assets/shots/` (ImageMagick, `-strip -sampling-factor 4:2:0
-interlace JPEG`, q82–84):

| source | output | size | bytes |
|---|---|---|---|
| `UnboltLauncher/docs/shots/rootforge-phase3-1366x768-home.png` | `rootforge-home.jpg` | 1200×675 | 64,219 |
| `UnboltLauncher/docs/shots/rootforge-phase3-home.png` | `rootforge-home-full.jpg` | 1660×1020 | 104,365 |
| `polyqon-web/pq-animtab2.png` | `polyqon-animations.jpg` | 540×960 | 43,076 |
| `polyqon-web/pq-animtab2.png` | `polyqon-animations-full.jpg` | 810×1440 | 76,641 |
| `polyqon-web/hub05.png` | `hub-05.jpg` | 540×960 | 49,854 |
| `polyqon-web/hub05.png` | `hub-05-full.jpg` | 810×1440 | 86,395 |
| `UnboltLauncher/builds/unbolt-home-010.png` | `unbolt-home-010.jpg` | 540×675 | 18,519 |
| `UnboltLauncher/builds/unbolt-home-010.png` | `unbolt-home-010-full.jpg` | 810×1440 | 46,610 |
| existing `orbit-gui.jpg` | unchanged (card + full) | 560×350 | 16,629 |

- The Unbolt Home card image is cropped to the bottom 1080×1350 of the screenshot (icons + dock),
  because a top-anchored 4:5 crop of that home screen is almost entirely wallpaper. The lightbox
  still opens the full 810×1440 screen.
- Removed (now 404, no references left): `rootforge-gui.jpg`, `rootforge-gui-full.jpg`,
  `polyqon-app.jpg`, `hub-gui.jpg`. The old RootForge shot also contained the donor phone's serial;
  the new one shows the primary device.
- No image was moved off-origin: all shots are same-origin assets and satisfy the
  `img-src 'self' data:` CSP. No KV image route was needed — `wrangler deploy` uploaded the assets.

Captions are honest about provenance: the PolyQon shot was captured on 0.2.11 (its header says so);
the lightbox caption notes that 0.2.14 ships the same tab plus the QMG installer and the recovery guard.

---

## 5. Versions manifest

- `tools/versions.meta.json` updated to the live versions: Hub 0.5.0 (+ deb 0.4.2), RootForge 2.4.0,
  Orbit 2.1.2, PolyQon module 0.3.3, PolyQon 0.2.14 (the 0.2.14/0.3.3 bump was made by the PolyQon
  owner mid-session; 0.2.13/0.3.2 are gone from KV).
- `tools/build_versions.py`: artifacts may now pin `size` + `md5` for files served from KV and not
  committed to `public/` (`"kv": true`). Pinned values win over a local file with the same name.
  `--check` passes again.
- Note: the local `public/downloads/polyqon-xposed-0.3.2.apk` was **not** byte-identical to the KV
  artifact (same size, different MD5 — rebuilt at 00:13 vs 00:02). That is why KV artifacts are
  pinned by hash in meta rather than hashed from disk. The 0.3.3/0.2.14 files are pinned to the live
  KV bytes (`9b16130d…`, `49b98043…`).

---

## 6. Deploy

Method: **`npx --yes wrangler@4.151.1 deploy`** from `/home/plomens/site-deploy` — works, including
asset upload. No API fallback and no KV image route were needed.

- Build hook ran `python3 tools/build_versions.py`; wrangler read **694** assets.
- Deploy 1 (14:50:35Z, version `1b1f8932-8c2c-4821-a49a-0ffb23d33673`): 13 new/modified assets
  (3 pages, `style.css`, `versions.json`, 8 JPEGs), worker upload.
- Deploy 2 (14:54:37Z, version `55111fa8-7903-405c-86a5-b4c637acb7c8`): evidence tab hrefs fixed
  (`index.html#x` → `#x`).
- Deploy 3 (15:03:24Z, version `66068ff2-245e-4e2d-bf11-133f695706e8`): `/about/` GitHub card
  replaced with the `/status/` card.
- Deploy 4 (15:07:09Z, version `b605fbdc-ed09-4dae-97d9-d853f764a0f3`): `/about/` version strings
  moved to PolyQon 0.2.14 / module 0.3.3; 2 assets uploaded.
- A parallel session deployed the device-lookup fix and the 0.2.14/0.3.3 release at 14:57:24Z,
  14:59:57Z, 15:04:44Z and 15:07:29Z (versions `c907afd3-…`, `dc4b85c2-…`). Those deploys ship the
  whole working tree, so the live pages combine this layout work with the owner's version data.

---

## 7. Verification (live, 2026-10-29 02:00–02:08 AEDT)

Status codes:

| URL | result |
|---|---|
| `/downloads/` | 200 · 18,405 B · `text/html` |
| `/about/` | 200 · 21,325 B · `text/html` |
| `/evidence/` | 200 · 57,107 B · `text/html` |
| `/assets/versions.json` | 200 · 1,966 B · `application/json`, 5 tools |
| `/assets/style.css` | 200 · 67,604 B (includes the `dl-*` rules) |
| `/assets/shots/rootforge-home.jpg` | 200 · 64,219 B |
| `/assets/shots/rootforge-home-full.jpg` | 200 · 104,365 B |
| `/assets/shots/polyqon-animations.jpg` | 200 · 43,076 B |
| `/assets/shots/polyqon-animations-full.jpg` | 200 · 76,641 B |
| `/assets/shots/hub-05.jpg` | 200 · 49,854 B |
| `/assets/shots/hub-05-full.jpg` | 200 · 86,395 B |
| `/assets/shots/unbolt-home-010.jpg` | 200 · 18,519 B |
| `/assets/shots/unbolt-home-010-full.jpg` | 200 · 46,610 B |
| `/assets/shots/orbit-gui.jpg` | 200 · 16,629 B |
| `/tools/unbolt-home/` | 200 |
| `/downloads/rootforge_2.4.0_all.deb` | 200 · 3,866,414 B · MD5 `04c3b50a…` |
| `/downloads/polyqon-app-0.2.14.apk` | 200 · 157,289 B · MD5 `49b98043…` |
| `/downloads/polyqon-xposed-0.3.3.apk` | 200 · 95,351 B · MD5 `9b16130d…` |
| `/downloads/polyqon-app-0.2.13.apk` (old) | 404 — removed from KV by the owner |
| `/downloads/UnboltHub-0.5.apk` | 200 · 5,960,085 B · MD5 `210c10e7…` |
| old `rootforge-gui*.jpg`, `polyqon-app.jpg`, `hub-gui.jpg` | 404 (removed) |

Other checks:

- `/assets/versions.json` (live) == `public/assets/versions.json` (built), ignoring `updated`.
- Every MD5 printed on `/downloads/` matches the live file it belongs to:
  `49b98043…` (PolyQon 0.2.14), `9b16130d…` (module 0.3.3), `210c10e7…` (Hub 0.5.0),
  `04c3b50a…` (RootForge 2.4.0), `3df197a7…` (Orbit 2.1.2).
- Page version badges: 2.4.0, 0.2.14, 0.3.3, 0.5.0, 2.1.2 — no 2.3.0 / 0.4.3 / 0.2.7 / 0.2.13
  strings left; every `/downloads/*` href on the page resolves 200.
- No launcher download anywhere: no `href` to a launcher APK on `/downloads/`; the only Unbolt Home
  link is `/tools/unbolt-home/`.
- Evidence section order and tab order verified from the live HTML (16 sections, 12 tabs).
- Link crawl of `/downloads/`, `/about/`, `/evidence/`: every same-origin link/image/script returns
  200, or a 307 to the canonical trailing-slash URL. R2 `.exe` links all 200.
- Lightbox: clicking the featured shot opens `.lightbox` with
  `/assets/shots/unbolt-home-010-full.jpg` (naturalWidth 810), caption present, closes on overlay
  click.
- Mobile (390×844): `scrollWidth == innerWidth` on all three pages (no horizontal overflow);
  evidence tab strip scrolls horizontally as intended.
- CSP unchanged (`img-src 'self' data:`, `frame-ancestors 'none'`), `x-frame-options: DENY`.

---

## 8. Known issues / not done

1. **Orbit screenshot is the existing low-res crop** (560×350, left 60 % black, shows the device
   serial and an IMEI label). Kept as instructed; replacing it needs a new capture from the Orbit
   app, which is out of scope here.
2. **PolyQon screenshot header reads v0.2.11** — it is the specified `pq-animtab2.png`. Captioned
   accordingly; a 0.2.14 capture would be better.
3. **`https://github.com/plomens` returns 404** — pre-existing, linked from `/community/`,
   `/credits/` and `/` (7 links). `/about/` no longer links it (the card now points to `/status/`).
   Either publish the repos or repoint the other pages.
4. **`/tools/unbolt-home/` is missing from `sitemap.xml`** (audit L-13). Not changed here.
5. **Static `.deb` downloads still serve `application/octet-stream` without a filename** (audit M-7).
   Browsers still download them (the links carry `download`), but the header is inconsistent with the
   KV-served deb.
6. **Concurrent edits:** another session is actively editing `src/index.js` (device lookup ranking,
   `DEVICE_REDIRECTS`, canonical link) and deploying. This work avoided those code paths; the live
   site currently combines both sets of changes. Re-check `git`/mtimes before the next deploy.
