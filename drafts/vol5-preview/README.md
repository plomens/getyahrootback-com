# Vol.5 draft — full site, ready for review

Status: **working copy, not deployed.** 2026-11-07.

> This is the second copy. The canonical copy lives with the release artifacts at
> `~/Desktop/Unbolt Vol.5/Website Draft/`. Keep the two in sync (`rsync -a --delete` from the
> Vol.5 copy to here, or edit here and mirror back before the push).

The draft is now the whole site, not just the homepage: `site/` is a complete copy of
`public/` with the Vol.5 homepage in place. It is meant to be served at the domain root.

Location: this working copy is `~/site-deploy/drafts/vol5-preview/`; the canonical copy is
`~/Desktop/Unbolt Vol.5/Website Draft/`. Nothing here is part of the signed release.

```
Website Draft/
  README.md      this file (never deployed)
  site/          the draft document root
```

## What is new for Vol.5

- **Homepage** rewritten for a shipped Vol.5 release: hero and terminal say "out now", the
  launch block announces the release, the family tiles read `vol.5`, the PolyQon track chip is
  `v0.6.16 · stable`, and the breakthrough log has a 2026-11-07 entry on top. Facts are quoted
  from `~/memory-bank/memory/builds/CURRENT.md`.
- The head is production-ready: real title/description, production CSP (Cloudflare Insights
  allowed), `og:url` = site root, no `noindex`.

## Polish pass on every page (353 HTML files)

Every page was checked, not sampled. What was measured and fixed:

| Area | Result |
|---|---|
| Rendered text overlap | 0 at 1280 px and 390 px. Two flags at 390 px are inside **closed `<details>`** (verified not hit-testable, so not painted); no real overlap. |
| Horizontal overflow | 0 pages exceed the viewport at either width. |
| Console / HTTP errors | 0 unexpected. The only 404s are `/__counter__` and `/__downloads__`, which the Worker serves in production (lines 228–229 of `src/index.js`). |
| Internal links | 13,153 checked; 2 resolve to `UnboltHome-0.19.5-release.apk`, which `.assetsignore` excludes and the Worker proxies from R2. |
| In-page anchors | 0 broken (104 candidates, all resolve; `/about/` → `/downloads/#featured` corrected to `#android`). |
| Structure | 1 `<h1>` per page, no duplicate IDs, no image without `alt`, no empty links or buttons, unique titles and descriptions on all 353 pages. |
| Copy scan | No filler/hype lexicon hits, no placeholders (`undefined`, `NaN`, `TODO`, `lorem`) in prose. Device data is untouched. |

### Defects fixed in this pass

1. **All 21 pages with a side "On this page" panel** (credits + 20 research pages) ran article
   text underneath the panel: Chrome does not shorten line boxes around a *sticky float*.
   Replaced with a grid column that reserves the space. The panel's intended `position: sticky`
   had also been silently overridden to `relative` by a later card-glow rule, so it never stuck;
   both are fixed and verified at 1000 / 1001 / 1100 / 1280 / 1440 / 1905 px.
2. **11 pages** had double-escaped entities rendering as literal `-&gt;` and `&lt;N&gt;` in code
   blocks (25 `&amp;gt;`, 13 `&amp;lt;`). Corrected.
3. **20 pages** had raw `&` in prose ("Plug In & Identify", "partitions & images"), which is
   invalid HTML. Escaped outside `<script>`/`<style>`.
4. **`/community/`** shipped a CSP `<meta>` with `frame-ancestors` and `report-uri`; browsers
   ignore both in a meta tag and logged two console errors on every load. Removed from the meta
   (the Worker still sends them as headers). The page was also missing the manifest,
   `theme-color`, `color-scheme`, apple-touch-icon and feed links every other page has; added.
5. **`/community/`** loaded `site.js?v=9` while the rest of the site is on `v=32` — a stale cache
   key could serve an old script. Fixed.
6. **`/downloads/`**: Unbolt Hub and PolyQon were duplicated as full cards in the *desktop*
   section, identical to their Android cards. Removed the duplicates and extended the group note
   to say where their desktop builds live. Orbit's fineprint was a bare `— · GPL-3.0`; it now
   reads `Linux and Windows · GPL-3.0`, and RootForge's says it is a desktop app that talks to
   the phone over adb.
7. **`/privacy/` and `/terms/`** titles said "Unbolt Lab" while the other 349 pages say
   "Unbolt Inc."; aligned. The footer keeps "Unbolt Lab (GetYahRootBack)" everywhere, matching
   the rest of the site.
8. **Spelling**: mixed US/UK in visible prose ("behavior" vs "colour/behaviour"). Unified to UK
   across the pages that had it.
9. **Assets**: `style.css` changed, so its cache key went `v=98` → `v=99` on all 353 pages, and
   the service-worker cache name went `unbolt-v3` → `unbolt-v4` so installed clients drop the old
   stylesheet.
10. Homepage details: duplicate `<h2>Android rooting, in the open</h2>` removed, broken
    `<br><br>What this is` paragraph replaced, "verified on hardware" contradiction with the open
    real-phone pass corrected (it now says emulator pass done, phone pass open), desktop version
    chip corrected to `3.3.x – 3.4.0`, terminal tool count corrected to six, `/fold6/` link
    removed (no such page).

## Preview locally

`tools/serve.py` serves `public/`, so point any static server at the draft root:

```sh
cd "~/Desktop/Unbolt Vol.5/Website Draft/site"
python3 -m http.server 8124
# http://127.0.0.1:8124/
```

Expected: 200 on pages and assets. `/__counter__` and `/__downloads__` 404 locally — those are
Worker-only endpoints, same as previewing `public/`.

## Promotion checklist (when the user says push)

1. `rsync -a --delete "$HOME/Desktop/Unbolt Vol.5/Website Draft/site/" ~/site-deploy/public/` (or copy the
   changed files; `site/` is a full mirror, so rsync is the honest way).
2. Regenerate `public/assets/versions.json` — it still reports the old versions and the
   "Vol.5 is coming soon" announcement. **The user is handling version numbers.**
3. Re-run `tools/site-audit.mjs` against the deployed preview.
4. Deploy only on explicit instruction. Nothing here is published.

## Known drift (left alone on purpose)

- **Version numbers and hashes** on the downloads page and in `assets/versions.json` describe the
  Vol.4 payload. The user said they will fix those before posting.
- `Unbolt Vol.5/README.md` top section is stale; `memory/builds/CURRENT.md` is the source of truth.

## Desktop-style navigation (2026-11-07, later same day)

The site now shares the desktop programs' shell on wide screens, with the same links, colours
and pages:

- **Left rail** (>= 1000px): brand + `VOL.5`, section labels (`OVERVIEW`, `LIBRARY`,
  `COMMUNITY`), the same ten destinations with icons and the sliding accent pill, and a
  `system live / VOL.5` footer — the same structure as the Qt apps' rail.
- **Top bar** carries the current page name on the left (like the desktop window title) and
  keeps `live` + the achievements pill on the right.
- **Below 1000px** the familiar bottom dock is unchanged — no rail, no labels, thumb-sized.
- Built by styling the existing `<nav id="dock">` links and enriching them from `site.js`
  (section labels, brand, footer, page title), so all 353 pages change together and no link
  target or feature moved. Colours, cards, type and motion are untouched.
- Hero stacks earlier (1000–1239px) because the rail narrows the content column.

## Achievements overhaul (2026-11-07)

`assets/achievements.js` + `.css` rebuilt:

- **Header pill**: progress ring + 🔥 streak + unseen dot. Opens the panel; `aria-expanded`.
- **Panel**: streak / days / pages / unlocked ring, overall progress bar, "next up" card with
  its own bar, the week strip, All/Earned/Locked filters and per-badge progress
  ("4 / 5 pages", "earned 7 Nov"). Focus trap, ESC, scroll lock, focus restore.
- **Badges**: 16, grouped by streak, exploration, time of day and ritual. New: research pages,
  device pages, downloads, methods, plus the completionist.
- **Toasts**: icon, name, one-line reason, dismiss button, timer bar; click opens the panel.
  Desktop stacks them; phones show one at a time so they never cover the page.
- **Motion**: staggered cards, shine on earned badges, ring fills; everything respects
  `prefers-reduced-motion`. No network, no accounts — state stays in localStorage.

Cache keys: `style.css?v=103`, `site.js?v=35`, `achievements.js?v=4`,
`achievements.css?v=4`, service worker `unbolt-v10` (which now precaches both
achievements files for the offline shell).

## Fact pass (2026-11-07)

Checked every claim that is not an app/program version, against the bank, the staged artifacts
and the live site.

Fixed:
- **Android floors now match the APK each page links.** Downloads: Home 0.20.0 = Android 8+
  (minSdk 26), PolyQon 0.6.5 = 9+, Hub 7+, Manager 8+ (26). The tools page and About sell
  Home 0.19.5, which is minSdk 29, so they say "Android 10+ … for this build".
- **Device map arithmetic:** "258 stub cards hidden" → 259 (30 checked + 259 = 289), and the
  line now says "no recent check" so the 30 "recently checked" cards are not confused with the
  25 "officially verified" ones.
- **OEM-unlock log entry:** title was "OEM unlocking is back …" while the entry itself said the
  unlock failed. Retitled to "the fuse still blocks the unlock"; added the later finding that
  the 2026-10-28 Download Mode run had a screen lock set (possible D2 gate) and a re-test is
  pending. Status page aligned: "What changed today" dated 2026-10-28, Download Mode bullet
  softened, re-root time "~2 min" → "~40 s" (its own evidence said ~40 s).
- **Fold 6 page:** "unlock chain fully mapped" → "unlock gate fully mapped".
- **Community:** the Telegram card pointed at `https://t.me/` (Telegram's homepage — no channel
  exists). Replaced with the Codeberg issue tracker. Meta description said GitHub → Codeberg.
- **PolyQon repo section:** "Coming to GitHub soon" → published on Codeberg (link). Orbit's
  "github repo" button linked to itself → "Source on Codeberg".
- **Downloads copy:** "each card can verify the download in place" was false (no verifier UI);
  now "shows the exact hash to compare". Xposed install note said "LSPosed or Vector" — Vector
  is a KernelSU manager, not an Xposed framework; now LSPosed only.
- **Downloads test line:** "Debian 13" (no evidence) → Ubuntu 26.04 (the actual build host);
  dropped the unverified Samsung Remote Test Lab claim.
- **Security:** sample commands now use `your-download.apk` instead of an old artifact name.
- **Brand casing:** PolyQon title/breadcrumb said "Polyqon".

Left for the version pass (per instruction):
- `assets/versions.json`, the downloads page versions/hashes, the "Vol.5 is coming soon"
  announcement, the generated-on date, tools/about version numbers and the "30 MB" size, and
  the homepage log's version numbers. When those are regenerated, re-check the floor strings:
  0.20.9 and 0.6.16 are both minSdk 26 (Android 8+).
- `scripts/build-downloads.py` was updated for the copy/desktop/floor/verification changes so a
  regeneration keeps them; its `COPY` floors are still hand-written and move with the manifest.

Completeness check: all 353 pages and 425 files are present; every page carries the rail and
page title on desktop and the familiar dock on mobile; search, device tabs + verified filter,
download details/hash copy, lightbox, feedback form and Ctrl+K were exercised; sitemap 351
URLs, search index 350 entries; 13,151 internal links resolve (the R2-served 0.19.5 APK is
excluded from Workers assets by design and returns 200 live).

## Devices + navigation pass (2026-11-07)

The device wiki is the biggest feature, so it got its own wiring test.

- **Brand pages were incomplete.** The map had 289 device cards, the 16 brand pages
  together showed 274: 18 devices were missing and 3 appeared twice. Rebuilt every brand grid
  from the map, so each brand lists exactly its devices — 289 unique cards, 0 duplicates, and
  the "N documented devices" line is computed from that list (Samsung 92, Xiaomi 58, …).
- **Breadcrumbs were wrong.** Device pages showed `home / devices/<slug>` where the middle
  crumb linked to the page itself, and brand/landing pages had none. Now every device is
  `home / devices / Brand / Device`, and `/devices/`, every brand page, `verified`, `plug-in`,
  `submit` and `fold6` all carry a real crumb.
- **Rooting tabs** (`Methods / Root Tips / Unlock status / Payloads`): they were a
  one-line sideways scroller on phones with the last tab clipped and out of sight, on a
  hard-coded black strip even in light mode. They wrap into two rows on ≤720px, use the page
  background with blur, and every tab stays visible. Active state verified on all four pages.
- **`/root-payloads/` had no active rail item** (the Rooting group regex missed it) — fixed,
  so all four rooting pages highlight Rooting.
- **Placeholders cleaned up.** 92 cards read `— · —`, 283 pages said `Kernel: —`, 260 `SoC: —`,
  153 `Android version: —`, 50 `Gotchas: —`. Now `Specs not recorded`, `not recorded`,
  `None recorded yet.`. Bad data fixed: Huawei Mate 60/70 had `63986220` in the Android field,
  Galaxy A02 had `Android`, Mate XT had `4` (HarmonyOS) — all set to `not recorded`. The JSON
  index stores empty strings instead of dashes (566 fields).
- Verified: 289 device pages reachable exactly once, all 16 brand tabs switch with cards,
  verified filter shows 30, card click → device page works, 0 missing links (except the
  R2-served 0.19.5 APK), 0 text overlaps / overflow / console errors at 1280 and 390.

Cache keys: `style.css?v=104`, `site.js?v=36`, service worker `unbolt-v12`.

## Content hub + accessibility (2026-11-07)

Five reference pages added to make the site a one-stop Android hub, all in the same shell,
with crumbs, footer links and the reference rail:

- **`/start/`** — root a phone in five steps, with a safety card and links into the wiki,
  methods, payloads and verification.
- **`/tools/`** — the six-tool index (docs or downloads, "what runs where", hash reminder).
- **`/glossary/`** — 47 boot/root/firmware terms, filterable in the browser (no network), one
  line each, expandable.
- **`/firmware/`** — what is actually in a Samsung package: AP/BL/CP/CSC/HOME_CSC, the
  `.tar.md5` wrapper, Odin vs OTA vs FUS, partition map, SW REV/anti-rollback, safety.
- **`/adb/`** — the ADB and fastboot commands this lab uses, grouped: connect, read properties,
  packages, files, logs, root, fastboot.

Wiring: footer links on every page except the offline shell; a **REFERENCE** group in the
desktop rail (hidden on phones, where the footer covers it); sitemap +5 URLs; search index
rebuilt (355 entries); each page has its own title/description/OG tags and crumb.

Accessibility pass with axe (15 pages × dark + light): **0 violations**. Fixed along the way:
the rail brand had a redundant `aria-label`, scrollable code blocks shared one landmark label,
the skip link sat outside a landmark, and the achievements pill's label did not contain its
visible text — it now carries a visually-hidden description instead of `aria-label`.

Verification: all 358 pages render clean at 1280 and 390 px (0 overlap, 0 overflow, 0 console
errors); links resolve apart from the R2-hosted 0.19.5 APK. Cache keys: style v107,
site.js v39, achievements.js v8, service worker `unbolt-v17`.

## Hub expansion + themes (2026-11-07, later)

**New pages** (all in the shared shell, crumbs, OG, footer links, sitemap + search):

- **Method pages** — `/methods/magisk/`, `/methods/kernelsu/`, `/methods/apatch/`,
  `/methods/temp-root/`, each with how it works, what you get, what it costs; the methods page
  now has a second tab strip (Overview / Magisk / KernelSU / APatch / Per-boot root).
- **CVE hub** — `/cves/` with a tracked table (CVE-2026-43499, -24090, -24088, -24091, -21385,
  KLCERT-25-012) and a page per advisory: component, patch state, relevance, timeline.
- **Device compare** — `/devices/compare/` picks two phones from the index and renders brand,
  Android, kernel, SoC, bootloader, root route and verification. Linked from the map.
- **Troubleshooting** — `/troubleshoot/` with 10 filterable failure cards (bootloop, Odin
  SetupConnection, SW REV, unofficial binaries, lost root, Play Integrity, no signal, fastboot,
  ADB, storage) and the shortest safe fix.
- **Wiki filters** — the device map now filters by **unlock state** and **Android version**
  alongside the verified toggle; 289 cards carry `data-unlock` / `data-android`, and the count
  updates live (e.g. locked → 67, Android 15 → 39, both → 30).

**Theme presets** — a palette button in the top bar opens a proper skin picker (7 presets:
System, Midnight, Orbit, Lava, Forest, Mono, Paper). Each preset replaces the full token set
(background, surfaces, borders, text, all accent families, the aurora field and the terminal),
not a tint. Stored per browser, applied before first paint, `System` follows the OS. The light
scheme was extracted to `assets/light.css` so a dark skin is never overridden by an OS light
media query, and Paper forces the light sheet on a dark OS. Picker is keyboard/ESC aware,
closes on outside click and scroll, and positions itself inside the viewport on phones.

Verification: 371 pages at 1280/390 → 0 overlaps, 0 overflow, 0 console errors; axe (WCAG 2.x)
on six skins × five page types → **0 violations**; compare, filters, troubleshooting filter and
method tabs exercised. Cache keys: style v114, theme v4, light v1, devices.js v4, SW v25.

## Readability + navigation polish (2026-11-07)

- **Text measure:** the reference pages (start, tools, glossary, firmware, ADB, methods, CVEs,
  compare, troubleshooting) now cap prose at **70ch** instead of running the full 988px column —
  measured paragraph width drops from ~988px (132 chars) to ~700px (about 70 chars).
- **Related links:** every new page ends with a "related" strip (2–4 contextual links), e.g.
  firmware → Orbit, methods, troubleshooting; CVE pages → hub, watchlist, landscape; methods
  pages → the other three methods, payloads, troubleshooting.
- **Homepage reference shelf:** a new section under "start here" with cards 05–08 (Glossary,
  Firmware, ADB reference, CVE hub) plus inline links to tools, troubleshooting, compare and
  start.
- **Picker accessibility:** axe passes with the theme popover open in system, paper, mono and
  lava (0 violations).
- Checked the new pages at **1280 / 768 / 390 / 320 px**: no horizontal overflow, every paragraph
  inside the measure, related block on every page. All 371 pages still render with 0 overlaps
  and 0 console errors at 1280/390.

Cache keys: `style.css?v=116`, service worker `unbolt-v27`.

## Responsive matrix, independent audit, cleanup (2026-11-07)

**Responsive / platform**
- Chromium: all **371 pages at 320 / 390 / 768 / 1000 / 1001 / 1280 / 1920 / 2560 px** (2,968
  loads) — 0 overflow, 0 text overlaps, 0 console errors; the rail/dock switch is correct at
  1000/1001.
- Edge widths on 17 page types: **320 → 3440 px in 31 steps** (527 loads) — clean.
- Landscape / short windows: 568×320, 667×375, 844×390, 932×430, 768×1024, 1024×768, 820×1180,
  1280×500, 1366×600, 1920×800, 1280×360, 3440×1440 — clean.
- **Firefox** (Gecko): all 371 pages at 320/390/768/1000/1280/1920 (2,226 loads) — clean.
- WebKit could not be launched here (Playwright WebKit is missing host libraries); the CSS
  features used are supported by Safari 16.2+ (`:has`, `color-mix`, `backdrop-filter`; view
  transitions degrade to a normal navigation).

**Independent manual audit (browser, page by page)** — fixed what it found:
- 9 verified Samsung pages said `SoC: not recorded` while their own spec note named the chip;
  filled in (A54/A55/A35/A36/A56 Exynos, S24U/S25/S25U/Flip6 Snapdragon).
- Device cards said "documented" for all 289; they now read **verified (30)** or **stub (259)**,
  matching the wiki's own language.
- Broken breadcrumbs on compare / CVE / troubleshooting pages; compare selects were unstyled.
- Glossary and troubleshooting rows had no expand affordance; they now show +/− and hover.
- Terminal status lines wrapped awkwardly; shortened to fit.
- The methods overview now uses the same 70ch reading measure as its sub-pages.

**Cleanup (build / AI residue)**
- Removed dead assets: `console.js`, `verify.js`, `live-information.json` (an orphaned Vol.4
  announcement), two unused Hub screenshots, and four old debs that were neither linked nor in
  the download manifest (`polyqon_0.4.0`, `orbit-fusclient_2.3.0`, `rootforge_2.6.0`,
  `unbolt-hub_0.6.0`).
- Removed the dead `/vol4-preview` branches from `site.js`, re-labelled the "Vol.4" CSS comments,
  and rephrased "auto-seeded stub" to "community stub".
- Scanned all copy for AI clichés (60 phrases) — only legitimate technical uses remain; no TODO,
  FIXME, lorem, placeholder or draft markers.
- `downloads/SHA256SUMS.txt` still verifies; the site tree has no empty dirs or stray backups.

**Staged state**
- Canonical: `~/Desktop/Unbolt Vol.5/Website Draft/site/` (371 pages); working copy
  `~/site-deploy/drafts/vol5-preview/site/` — `diff -rq` identical.
- Cache keys: `style.css?v=120`, `site.js?v=41`, `theme.js?v=4`, `light.css?v=1`,
  `devices.js?v=4`, `achievements.js?v=8`, service worker `unbolt-v32`.
- Waiting only on the version batch: `assets/versions.json` (announcement + tool entries), the
  downloads page versions/hashes and generated-on date, tools/about versions, and the homepage
  log versions. When 0.20.9 / 0.6.16 are written into the manifest, set the Home and PolyQon
  floors to **8+ (minSdk 26)** — the current 10+/9+ strings describe the older files.
