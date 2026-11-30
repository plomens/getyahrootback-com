# Unbolt — End-to-End Site Audit

**Target:** https://getyahrootback.admindashboard.dev/
**Source:** `/home/plomens/site-deploy` (`src/index.js`, `public/`)
**Date:** 2026-10-29, ~01:10–01:50 AEDT (requests served 2026-10-28 14:10–14:50 UTC)
**Mode:** Read-only. No source edits, no deploy, no DNS/KV changes, no form submissions.
**Method:** curl header/body matrix, 381-URL crawl, sitemap verification, hash verification against
`/home/plomens/UnboltLauncher/builds/0.1/SHA256SUMS`, Playwright (Chromium 141) at 390×844 and
1440×900 plus 320/360/414/768/834/1024/1180/1280 widths, axe-core 4.14, Lighthouse 13.5.

---

## Executive summary

The site is structurally sound: every sitemap URL resolves, every top-level page renders, the four
published binaries are byte-exact, and the launcher is not downloadable. The problems are
**correctness and trust**, not availability.

**Two blockers:**

1. **The device lookup returns the wrong phone for ordinary searches.** "Pixel 10" → *Pixel 10 Pro
   XL*; "Pixel 9" → *Pixel 9 Pro Fold*; "Galaxy S25" → *S25 FE*. On a site whose stated purpose is
   "one wrong file can brick a phone", this is the single most dangerous defect found.
2. **The downloads page mislabels versions.** The Orbit card says **v2.4.0** while serving
   `orbit-fusclient_2.1.2_all.deb`; the same card's Windows row says 2.1.2. RootForge/Orbit/PolyQon/
   Hub Windows builds are labelled 2.1.2 / 0.2.1 / 0.4.1 against current 2.4.0 / 0.2.13 / 0.5.0.
   Caused by blind `replaceAll()` string surgery in `src/index.js:1100–1117`.

**Top five fixes, in order:**

| # | Fix | Finding |
|---|-----|---------|
| 1 | Fix lookup ranking (exact model/title before substring; strip brand prefix) | B-1 |
| 2 | Render download labels from `versions.json`, delete the `replaceAll` block | B-2 |
| 3 | Stop claiming the launcher is "in production"; it has no download | H-1 |
| 4 | Add `SECURITY_HEADERS` to the two worker responses that bypass them | H-2 |
| 5 | Add `pre { overflow-x:auto }` — mobile users currently cannot read PolyQon commands | H-6 |

Counts: **2 blocker, 6 high, 20 medium, 14 low**.

---

## Blockers

### B-1 — Device lookup resolves to the wrong device for common queries

**Where:** `GET /api/device?model=…` and the client-side search on `/devices/plug-in/`
(`public/assets/devices-lookup.js`).

**Evidence (live API, 2026-10-29):**

| Query | Returned | Expected |
|---|---|---|
| `Pixel 10` | `google--pixel-10-pro-xl` — Google Pixel 10 Pro XL | `google--pixel-10` |
| `Pixel 9` | `google--pixel-9-pro-fold` — Google Pixel 9 Pro Fold | `google--pixel-9` |
| `Pixel 8` | `google--pixel-8-pro` — Google Pixel 8 Pro | `google--pixel-8` |
| `Galaxy S25` | `samsung--samsung-galaxy-s25-fe` — Galaxy S25 FE | `samsung--samsung-galaxy-s25` |
| `Galaxy S24` | `samsung--samsung-galaxy-s24-series` — S24 series | `samsung--samsung-galaxy-s24` |

```
$ curl -sG --data-urlencode 'model=Pixel 10' https://getyahrootback.admindashboard.dev/api/device
{"ok":true,"found":true,"device":{"slug":"google--pixel-10-pro-xl","title":"Google Pixel 10 Pro XL", …}}
```

**Cause:** `src/index.js:895–909`. The "exact" test compares the **full title including brand**
(`"google pixel 10" === "pixel 10"` → false), then the fallback returns the *first* substring match
in index order. The index is alphabetical, so `…-pro-xl` precedes `…-pro` precedes the base model.
The client has the same logic, plus a second bug: `full = brand + " " + title`
(`devices-lookup.js:70`) double-prefixes the brand (`"google google pixel 10"`).

**Impact:** A Pixel 10 owner following "Plug in & identify" is shown Pixel 10 Pro XL bootloader and
root instructions. Same class of error as the "wrong file bricked my phone" problem the site exists
to prevent.

**Fix:** Rank matches — (1) exact `model_numbers`, (2) exact slug, (3) exact title with the brand
prefix stripped, (4) shortest title containing the query (not first-in-array). Drop the
`brand + " " + title` concatenation. Add regression tests for `Pixel 10`, `Pixel 9`, `Pixel 8`,
`Galaxy S25`, `Galaxy S24`.

---

### B-2 — Download version labels contradict the binaries they serve

**Where:** `/downloads/` (tool cards), caused by `src/index.js:1100–1117`.

**Evidence:**

- Live Orbit card row: `<a href="orbit-fusclient_2.1.2_all.deb">Linux (.deb)</a> … v2.4.0 · dpkg -i`
  — same card's Windows row: `v2.1.2 · standalone`.
- `dpkg-deb -I orbit-fusclient_2.1.2_all.deb` → `Package: orbit-fusclient`, `Version: 2.1.2`.
- `/assets/versions.json` → `"orbit": {"version": "2.1.2"}`.
- `/tools/orbit/` → "release v2.1.0".
- Three different Orbit versions on one site: **2.4.0 / 2.1.2 / 2.1.0**.

**Cause:** `html.replaceAll("v2.1.2 · dpkg -i", "v2.4.0 · dpkg -i")` was written for RootForge but
the same string exists in the Orbit card, so both were rewritten.

**Related stale labels on the same page:**

| Tool | Label shown | Actual artefact |
|---|---|---|
| RootForge Windows | `.exe (2.1.2)` | 2.4.0 is current |
| PolyQon Windows | `.exe 0.2.1` | 0.2.13 is current |
| Unbolt Hub Windows | `.exe 0.4.1` | 0.5.0 is current |
| Unbolt Hub Linux | `v0.4.2 · dpkg -i` | correct file, but `versions.json` says tool `0.5.0` |

**Impact:** Users cannot tell which build they are installing. This is the page people use before
flashing a phone.

**Fix:** Delete the string-replacement block and render each card from `versions.json` (single source
of truth). If that is too large a change now, scope the replacement to the RootForge card and correct
the Orbit row to `2.1.2`. Add a build-time assertion that the label version equals
`dpkg-deb -f <file> Version` / `aapt dump badging <apk> versionName`.

---

## High

### H-1 — The launcher is announced as "in production" but is unpublished and undownloadable

**Where:** `/` (log), `/downloads/` (card), `/tools/unbolt-home/`.

**Evidence:**

- `/` — "**Unbolt Home is in production** — we're building a next-gen launcher…" and a log entry
  "**Unbolt Home enters production**".
- `/downloads/` card — badge `● in production`, followed by the section header `IN DEVELOPMENT`, with
  only a "Read the build" button.
- `/tools/unbolt-home/` — "The build is in progress." / "Test builds are internal while we polish…".
- No download path exists (correctly): `/downloads/UnboltHome-0.10-release.apk`, `/downloads/unbolt-home.apk`
  and four other guesses → 404; launcher absent from `versions.json`; no link anywhere.

**Impact:** Users read "in production", look for a download, find none, and conclude the site is
broken. It also contradicts the deliberate "do not publish the launcher" policy.

**Fix:** Pick one status word — "in development" — and use it on all three surfaces. Replace the
duplicated CTA with a single "Follow the build" (see L-1) or a mailing-list/"notify me" action.

---

### H-2 — `/tools/unbolt-home/` is served with no security headers at all

**Where:** `https://getyahrootback.admindashboard.dev/tools/unbolt-home/` (`src/index.js:997–1004`).

**Evidence (curl -I):**

```
HTTP/2 200
content-type: text/html; charset=utf-8
cache-control: no-cache, no-store, must-revalidate
strict-transport-security: max-age=15768000; includeSubDomains
x-content-type-options: nosniff
```

Missing versus every other HTML page: `content-security-policy`, `x-frame-options`,
`referrer-policy`, `permissions-policy`, `cross-origin-opener-policy`,
`cross-origin-resource-policy`, `x-permitted-cross-domain-policies`.

`/assets/versions.json` (`src/index.js:1005–1012`) has the same gap.

**Impact:** The one page about an unreleased product is framable (clickjacking) and has no CSP.
Inconsistent posture is also a maintenance trap: the next worker-rendered route will copy the wrong
pattern.

**Fix:** Return `htmlHeaders()` for the page and `new Headers(SECURITY_HEADERS)` for the JSON.

---

### H-3 — CSP blocks Cloudflare's injected script on every page (2 console errors per page)

**Where:** all HTML pages; CSP at `src/index.js:5–14`.

**Evidence (Chromium console, every page):**

```
Executing inline script violates the following Content Security Policy directive
'script-src 'self' https://static.cloudflareinsights.com'.
Either the 'unsafe-inline' keyword, a hash ('sha256-…'), or a nonce ('nonce-…') is required…
```

Two violations per page load. Lighthouse `errors-in-console` **scores 0 (fail)** and `inspector-issues`
reports "Content security policy" on both `/` and `/downloads/` (Best Practices 92/100).

The blocked script is Cloudflare's `challenge-platform/scripts/jsd/main.js` injection (bot
management), **not** the analytics beacon — the beacon itself loads and POSTs to same-origin
`/cdn-cgi/rum` (204), so `connect-src 'self'` is fine.

**Impact:** Console noise on 100% of page views, a red Best-Practices audit, and Cloudflare's JS
detection is silently non-functional. Any future CSP report-only rollout will be drowned in noise.

**Fix:** Either disable Cloudflare Bot Fight Mode / JS detections for this zone, or inject a nonce via
a Cloudflare Transform Rule and add `'nonce-…'` to `script-src`. Do not add `'unsafe-inline'`.

---

### H-4 — ~14.8 MB of proprietary Samsung/Qualcomm firmware blobs are publicly downloadable

**Where:** `/evidence/artifacts/` (linked from `/evidence/`).

**Evidence:**

| File | Bytes | Content-Type |
|---|---:|---|
| `abl.elf` | 2,441,528 | *(none)* |
| `abl.elf.encrypted` | 2,441,528 | *(none)* |
| `tz.mbn` | 4,121,520 | *(none)* |
| `uefi.elf` | 3,089,272 | *(none)* |
| `xbl_s.melf` | 1,098,580 | *(none)* |
| `vaultkeeper.mbn` | 1,065,560 | *(none)* |
| `keymint.mbn` | 425,440 | *(none)* |
| `libQSEEComAPI.so` | 70,568 | `application/octet-stream` |

**Impact:** Redistribution of Samsung/Qualcomm TEE and boot-chain binaries creates DMCA/legal exposure for the
project and directly contradicts the site's own footer: *"research on our own device — no binaries,
no secrets"*. It also hands attackers a versioned map of the exact TEE build.

**Fix:** Remove the artefacts from `public/` (or move behind an authenticated store), keep the
analysis pages, and correct the footer claim. This is a policy call for the owner, not a code fix.

---

### H-5 — Duplicate device pages with conflicting unlock facts are live and indexed

**Where:** `/devices/samsung--galaxy-z-fold-6/` vs `/devices/samsung--samsung-galaxy-z-fold-6/`;
same pattern for `samsung--galaxy-s26-ultra` and `xiaomi--17`.

**Evidence:**

```
/devices/samsung--galaxy-z-fold-6/          title "Samsung Galaxy Z Fold 6 (SM-F956B)"
  android "16 (One UI 8.5)"
  bootloader "locked — One UI 8 builds ship without the OEM-unlock toggle"
  status "temp root (per-boot) — KernelSU-Next"

/devices/samsung--samsung-galaxy-z-fold-6/  title "Samsung Galaxy Z Fold 6"
  android "15"
  bootloader "varies — the OEM-unlock toggle was removed from recent One UI 8 builds"
  status "Magisk / KernelSU after unlock"
```

Both URLs return 200 and **both are in `sitemap.xml`**. The same duplication exists for
`samsung--galaxy-s26-ultra` / `samsung--samsung-galaxy-s26-ultra` and `xiaomi--17` /
`xiaomi--xiaomi-17`. `docs/DEVICE-WIKI.md` already flags this; it is still live.

**Impact:** For the site's flagship device, two indexed pages give different Android versions and
different unlock advice. Conflicting unlock guidance is a bricking risk, and it splits search equity.

**Fix:** 301 the duplicate slugs to the survivor (worker map or `_redirects`), remove them from the
sitemap, and add `<link rel="canonical">` to the survivor.

---

### H-6 — PolyQon command blocks are clipped on mobile with no way to scroll

**Where:** `/tools/polyqon/` at 390 px (and one truncated FUS URL on `/tools/orbit/`).

**Evidence (Playwright, 390×844):**

```
<pre> #1  scrollWidth 671  clientWidth 358  overflow-x visible
<pre> #2  scrollWidth 850  clientWidth 358  overflow-x visible
parent: article.content { overflow-x: clip }   ← clips, no scrollbar
```

Screenshot shows lines ending mid-command: `$ polyqon apply --accent "#2D00FF"   # recolou…`.
`/tools/orbit/` has the same class of defect: a `<code>` hostname 438 px wide inside a 334 px `<li>`,
clipped at 358 px, with no break opportunity.

**Impact:** The install instructions — the whole point of the page — cannot be read or copied on a
phone. Page-level horizontal scroll is correctly suppressed, so there is no workaround.

**Fix:** `pre { overflow-x: auto; }` and `code { overflow-wrap: anywhere; }`; keep `.content`
clipping only where intended.

---

## Medium

### M-1 — `.bak` build artefacts and reports are public and leak local paths

```
GET /assets/devices-merged.json.bak-2026-10-28        200  967,697 B
GET /assets/devices-merged-report.json.bak-2026-10-28 200  192,098 B
  → contains "inputs": { "index": "/home/plomens/devices-index.json", … }
GET /assets/devices-merged.json                       200  1,034,205 B
GET /assets/devices-merged-report.json                200  204,185 B
GET /assets/devices-merged-redirects.json             200   37,953 B
```

Stale build data, internal generation metadata, and the maintainer's home directory. **Fix:** delete
from `public/` (or block `*.bak*` in the worker) and add `public/assets/*.bak*` to `.gitignore` /
the deploy exclude list. The redirects file is written by `tools/merge-devices.mjs` but never read at runtime by any page or
client script — dead weight on the public origin.

### M-2 — `og:image` is a 404 on every page

`<meta property="og:image" content="https://getyahrootback.admindashboard.dev/assets/og.png">`
(`src/index.js:96`) but `GET /assets/og.png` → **404**. Every social share renders without a card.
**Fix:** add `public/assets/og.png` (1200×630) or remove the tag.

### M-3 — No canonical URLs anywhere

14/14 top-level pages and sampled device pages have no `<link rel="canonical">`. Combined with H-5
and the 223 duplicated-brand slugs (M-11), this leaves search engines to choose canonicals.
**Fix:** emit `<link rel="canonical" href="https://getyahrootback.admindashboard.dev<path>">` in
`pageShell()` and in the static page template.

### M-4 — No skip link

No "skip to content" link on any page; the header has 9 nav links before `<main>`. WCAG 2.4.1
(Bypass Blocks) is not met for keyboard users. **Fix:** `<a class="skip" href="#main">Skip to content</a>`
as the first focusable element.

### M-5 — `/devices/` tab list has invalid ARIA (axe: **critical**)

```html
<div class="brand-tabs" id="brand-tabs" role="tablist">
  <button class="brand-tab" data-brand="asus">Asus</button> …
```

`role="tablist"` with non-`tab` children. `aria-selected` is set by JS on plain buttons, which is
invalid. axe: `aria-required-children` — *"Element has children which are not allowed: button"*
(critical, both viewports). **Fix:** either add `role="tab"` + `aria-controls` + `role="tabpanel"`
and roving tabindex/arrow keys, or (simpler, recommended) drop `role="tablist"` and treat them as
filter buttons in a `role="group"` with `aria-pressed`.

### M-6 — `/tools/orbit/` has no `<h1>`

Headings start at `<h3>Orbit.</h3>` and `<h3>Orbit — firmware…</h3>`. All other pages have exactly
one H1. **Fix:** promote the page title to `<h1>` and demote the rest.

### M-7 — Static `.deb` downloads have inconsistent type and no filename

| URL | Content-Type | Content-Disposition |
|---|---|---|
| `/downloads/rootforge_2.4.0_all.deb` (KV) | `application/vnd.debian.binary-package` | `attachment; filename="rootforge_2.4.0_all.deb"` |
| `/downloads/orbit-fusclient_2.1.2_all.deb` (static) | `application/octet-stream` | *(none)* |
| `/downloads/unbolt-hub_0.4.2_all.deb` (static) | `application/octet-stream` | *(none)* |

**Fix:** set the type/filename for static `.deb` in the worker (or a `_headers` rule), matching the KV
path.

### M-8 — `/evidence/artifacts/*` have no `Content-Type` header

Header dump shows no `content-type` line for `.elf`/`.mbn`/`.melf`, plus
`cache-control: no-cache, no-store, must-revalidate` on multi-megabyte files. **Fix:** if the files
stay (see H-4), serve `application/octet-stream` with a long cache TTL.

### M-9 — `/__health__` is public and discloses traffic + security counters

```
GET /__health__ → 200
{"ok":true,"visitsToday":768,"visitsTotal":2227,"uniquesToday":160,"alertsToday":28,"alertsTotal":200,…}
```

No key required, while `/__stats__` and `/__security__` do require one (and correctly 404 without it).
`/__devsubs__` returns `401 nope` without a key, which confirms the endpoint exists. **Fix:** put
`/__health__` behind `STATS_KEY` (or return only `{"ok":true}` publicly).

### M-10 — The 404 page links to a broken endpoint

`public/404.html:46` → `<a href="/__device__">device lookup</a>`. Live: `GET /__device__` →
**400 "bad request"** (the path fails `PATH_RE` because it starts with `_`; the real endpoint is
`/api/device`). **Fix:** point the link at `/api/device` or at `/devices/plug-in/`.

### M-11 — 223 of 274 device slugs duplicate the brand (`brand--brand-model`)

```
asus--asus-zenfone-12-ultra, honor--honor-50, huawei--huawei-mate-50,
samsung--samsung-galaxy-s25, xiaomi--xiaomi-17, …
```

223/274 index entries, 223 directories. Functional but poor URL quality and a duplicate-brand signal
to search engines. **Fix:** normalise slugs at generation time (`brand--model`), 301 old → new, update
the index and sitemap in the same release.

### M-12 — `unbolt-hub` advertises version 0.5.0 but points its `.deb` at 0.4.2

```json
"unbolt-hub": { "version": "0.5.0", "apkVersion": "0.5.0",
                "deb": "/downloads/unbolt-hub_0.4.2_all.deb", "debSize": 149678 }
```

An ecosystem client that reads `version` and installs `deb` gets 0.4.2 while believing it has 0.5.0.
**Fix:** publish a 0.5.0 `.deb`, or split `apkVersion`/`debVersion` explicitly.

### M-13 — The live device index is not the repo's device index

```
live /assets/devices-index.json : 274 entries, md5 12eadb92dd9e535a8660e6129473cd54
repo public/assets/devices-index.json : 270 entries, md5 c91b42357431ef1e21c5ce8cab05146e
live-only: samsung--galaxy-z-fold-6-bit2, samsung--samsung-galaxy-s26-ultra,
           samsung--samsung-galaxy-z-fold-6, xiaomi--xiaomi-17
```

The worker serves the KV key `devices-index` (`src/index.js:1027–1037`) and it shadows the deployed
file. A clean redeploy from `public/` would silently drop four devices from lookup. **Fix:** make KV
the only source and document the publish step, or delete the KV override and rebuild the index in the
deploy pipeline.

### M-14 — `www.` does not resolve

`curl https://www.getyahrootback.admindashboard.dev/` → `Could not resolve host` (DNS NXDOMAIN).
Anyone typing `www.` gets a browser error, not a redirect. **Fix:** add a `www` CNAME + redirect rule.

### M-15 — Visit counting is on the request critical path

`src/index.js:1038–1041` awaits `recordVisit()` before serving any `.html`; `recordVisit`
(`:509–528`) performs **2 KV reads + 2 KV writes** per page view. Observed TTFB: 1.43 s cold, ~0.10 s
warm; Lighthouse "server response time" 1,820 ms. **Fix:** `ctx.waitUntil(recordVisit(...))` (pass
`ctx` into `fetch`), and batch the two writes.

### M-16 — Old binaries remain downloadable at guessable URLs

Not linked, still 200: `UnboltHub.apk` (95,638 B, pre-0.5), `polyqon-0.2.7.apk`, `polyqon-0.3.apk`,
`polyqon-xposed-0.3.0.apk`, `rootforge_2.1.2_all.deb` (17 MB), `rootforge_2.3.0_all.deb`.
**Fix:** remove them, or 301 to the current file; keep at most one "legacy" build per tool.

### M-17 — Only one of five download cards publishes a checksum

The Orbit card shows `md5 3df197a7…`; RootForge, PolyQon, PolyQon Xposed and Unbolt Hub cards show
neither size nor hash. `versions.json` has MD5 only (no SHA-256). **Fix:** publish SHA-256 for every
artefact on the card and in `versions.json` (the values already exist in
`builds/0.1/SHA256SUMS`).

### M-18 — Orbit and PolyQon share one meta description

Both: `"Open-source tools by Unbolt Inc. — Orbit, PolyQon, RootForge."` **Fix:** write per-tool
descriptions in `public/tools/*/index.html`.

### M-19 — Mobile: the status badge collides with the tool name at 390 px

On `/downloads/`, the Unbolt Home card: name box ends at x=192, badge starts at x=191 (1 px overlap
plus a 16 px glow), so "in production" visibly sits on the "e" of "Home". **Fix:** allow
`.tool-card-head` to wrap (`flex-wrap: wrap`) or reduce the badge at ≤430 px.

### M-20 — HSTS is only 6 months

`strict-transport-security: max-age=15768000; includeSubDomains` (182 days, no `preload`).
**Fix:** raise to `max-age=31536000; includeSubDomains; preload` once the apex is confirmed stable.

---

## Low

| ID | Finding | Evidence / fix |
|---|---|---|
| L-1 | Duplicate primary CTA on `/tools/unbolt-home/` | Two identical `<a class="btn" href="/#log">Follow the build</a>` (source `src/index.js:339–342`). Remove one. |
| L-2 | Wrong nav item highlighted on `/tools/unbolt-home/` | Nav marks **"Log"** active (`pageShell(..., "log", ...)`), so the site says you are on the log page. Use a dedicated key or no active state. |
| L-3 | `/tools/unbolt-home` (no trailing slash) returns 404 | Every other section 307-redirects to its slash form. Handle `tools/unbolt-home` in the worker redirect. |
| L-4 | Orbit page says "release v2.1.0" | `/tools/orbit/` vs `versions.json` 2.1.2 and deb 2.1.2. Update copy. |
| L-5 | `<summary>` tap targets are 18 px tall | `/downloads/` and `/evidence/` — WCAG 2.5.8 needs 24×24 unless inline. Add padding. |
| L-6 | No `aria-current="page"` | Active nav link is `class="active"` only. Add `aria-current`. |
| L-7 | Top `<nav class="nav">` has no accessible name | The bottom nav is `aria-label="primary"`; the top one is unlabeled → two unnamed/duplicate navigations. Label them "Main" / "Mobile". |
| L-8 | No `prefers-reduced-motion` support | 16 `@keyframes` (aurora drift, twinkle, glitch, pulse) and zero reduced-motion queries. Add a media query that disables decorative animation. |
| L-9 | Orbit screenshot is ~45% empty black | `assets/shots/orbit-gui.jpg` (560×350) has the window pushed right; the card reads as a broken image. Re-crop. |
| L-10 | Unbolt Home card leaves ~500 px of dead space | 5 cards in a 2-column grid → odd row and unequal card heights. Make the card span the row or add a 6th card. |
| L-11 | "Docs & credits →" arrow overlaps the text | `/downloads/` Orbit card: `credits→`. Add gap/margin. |
| L-12 | HTML is edge-cached while declaring `no-store` | `cf-cache-status: HIT` + `cache-control: no-cache, no-store, must-revalidate`. Content is currently fresh (diffed `/about/` against source: identical apart from the `?v=40` rewrite and Cloudflare's injected script), but a Cache Rule is overriding origin headers. Decide one policy. |
| L-13 | `/tools/unbolt-home/` missing from `sitemap.xml` | Page is linked from `/` and `/downloads/`; either add it or `noindex` it deliberately. |
| L-14 | `sitemap.xml` has no `<lastmod>` | 328 URLs, no dates. Add per-page lastmod. |

---

## Appendix A — Page matrix

All requests 2026-10-29, Chromium 141, `--headless`.

| URL | Status | H1 | Console errors (excl. CSP) | H-scroll 390 | H-scroll 1440 |
|---|---|---|---|---|---|
| `/` | 200 | 1 | 0 | no | no |
| `/downloads/` | 200 | 1 | 0 | no | no |
| `/tools/unbolt-home/` | 200 | 1 | 0 | no | no |
| `/tools/polyqon/` | 200 | 1 | 0 | no (content clipped) | no |
| `/tools/orbit/` | 200 | **0** | 0 | no (one URL clipped) | no |
| `/devices/` | 200 | 1 | 0 | no | no |
| `/evidence/` | 200 | 1 | 0 | no | no |
| `/community/` | 200 | 1 | 0 | no | no |
| `/credits/` | 200 | 1 | 0 | no | no |
| `/about/` | 200 | 1 | 0 | no | no |
| `/methods/` | 200 | 1 | 0 | no | no |
| `/donate/` | 200 | 1 | 0 | no | no |
| `/status/` | 200 | 1 | 0 | no | no |
| `/research/` | 200 | 1 | 0 | no | no |
| `/this-page-does-not-exist-xyz` | **404** (custom page) | 1 | 1 (the 404 itself) | no | no |

Nav: 9 links visible ≥1024 px, burger menu <1024 px; burger opens a full-width menu with 48 px rows;
bottom nav is fixed with 96 px body padding, so the footer counter is never obscured. No horizontal
page scroll on `/` at 320/360/390/414/768/834/1024/1180/1280/1440, nor on any of the 14 pages at
390/1440.

**Link crawl:** 381 internal URLs discovered from the 14 top-level pages, **1 transient timeout**
(`/tools/polyqon/index.html`, 200 on retry), **0 broken**. **Sitemap:** 328/328 URLs return 200.
Broken link not caught by the crawl: `/__device__` on the 404 page (M-10).

---

## Appendix B — Download verification

Hashes compared against `/home/plomens/UnboltLauncher/builds/0.1/SHA256SUMS` (`sha256sum -c` → all OK).

| URL | Bytes | MD5 | SHA-256 | Verdict |
|---|---:|---|---|---|
| `/downloads/UnboltHub-0.5.apk` | 5,960,085 | `210c10e7a6bd0f716db5e9795b241ec8` | `18e12159…c8599c8a7` | ✅ exact match |
| `/downloads/polyqon-app-0.2.13.apk` | 259,713 | `244f47f0ef60859eec4fdffb0b67a3f8` | `40dfe364…d5568a9fb` | ✅ exact match |
| `/downloads/polyqon-xposed-0.3.2.apk` | 95,351 | `43628b939b434648bcc2f9e9e2bca5b2` | `9a110f26…9291f7e6` | ✅ exact match |
| `/downloads/rootforge_2.4.0_all.deb` | 3,866,414 | `04c3b50a2b629e584bff486ae3454cc2` | `fa8a897b…63ce41d4` | ✅ exact match |

All four are real archives, not HTML error pages (`PK\x03\x04` / `!<arch>`), and the APK manifests
match `versions.json`:

```
com.unbolt.hub    versionName 0.5.0   label "Unbolt Hub"
com.polyqon.app   versionName 0.2.13  label "PolyQon"
com.polyqon.xposed versionName 0.3.2  label "PolyQon Xposed 0.3.2"
rootforge         Version 2.4.0       Architecture all
```

**Launcher is not downloadable** — verified: not in `versions.json`, no link in any page, six guessed
paths 404 (`/downloads/UnboltHome-0.10-release.apk`, `/downloads/UnboltHome.apk`,
`/downloads/unbolt-home.apk`, `/downloads/UnboltHome-0.10-debug.apk`,
`/assets/UnboltHome-0.10-release.apk`, `/UnboltHome-0.10-release.apk`). The local build
`com.unbolt.home 0.10` exists only under `builds/0.1/`.

**Content-Type / Disposition:** KV-served files are correct (`application/vnd.android.package-archive`
/ `application/vnd.debian.binary-package` + `attachment; filename=…`). Static `.deb` files are
`application/octet-stream` with no disposition (M-7). `/evidence/artifacts/*` have no `Content-Type`
at all (M-8). No HTML-as-binary cases found.

**External Windows builds** (`pub-02cbdca8b1e04b4f8c21121d88953e80.r2.dev`): all four return 200 with
`application/x-msdownload` and real sizes (Orbit 16.2 MB, PolyQon 32.4 MB, RootForge 51.2 MB,
UnboltHub 33.2 MB) — but they are stale builds (B-2) served from a `r2.dev` development host with no
published checksums.

---

## Appendix C — Accessibility detail

axe-core 4.14, WCAG 2.0/2.1/2.2 A+AA, both viewports:

| Rule | Impact | Nodes | Where |
|---|---|---:|---|
| `color-contrast` | serious | 2–3/page | footer disclaimer, `.term-title`, `.term-out`, `.tagline`, inline `code` |
| `aria-required-children` | **critical** | 1 | `#brand-tabs` on `/devices/` |
| `heading-order` (manual) | — | — | `/tools/orbit/` starts at `h3`, no `h1` |

Measured contrast (computed colours, not animation frames):

| Pair | Ratio | AA (4.5:1) |
|---|---:|---|
| `--faint #4d5764` on `--panel #10151d` (footer) | **2.50** | ❌ |
| `--faint #4d5764` on `--bg #0a0e14` (`.term-title`) | **2.64** | ❌ |
| `#69727e` on `#0a0e14` (`.term-out`, `.tagline`) | **3.97** | ❌ |
| `#6f7985` on `#10151d` (`.wiki-sub`, `.start-lead`) | **4.14** | ❌ |
| `--dim #7d8794` on `--bg` | 5.31 | ✅ |
| `--text #dbe2ea` on `--bg` | 14.81 | ✅ |

Note: a second axe run without a settle delay reported ~40 extra `color-contrast` failures on
`/downloads/` `.compat-*` elements. Those are **false positives** from the card fade-in animation
(axe sampled mid-transition: `#0b1115` on `#0a0e14`); computed colours at rest are `#dbe2ea` on
`#10151d` (14.0:1) and the screenshot is clearly legible. Excluded from the count above.

Positives: focus ring is visible (Chromium two-tone ring, verified by screenshot), all images have
`alt`, `lang="en"` on every page, one `h1` per page (except Orbit), `<main>`/`<footer>` landmarks,
burger menu has `aria-label`, footer links have 40 px min height.

Lighthouse 13.5 (mobile, simulated throttling):

| Page | Performance | Accessibility | Best Practices | SEO |
|---|---:|---:|---:|---:|
| `/` | 96 | 95 | 92 | 100 |
| `/downloads/` | 99 | 95 | 92 | 100 |

---

## Appendix D — Security header matrix

| Header | Static HTML | Worker HTML (`/community/`, `/credits/`) | `/tools/unbolt-home/` | `/assets/versions.json` | Downloads (KV) | Artifacts |
|---|---|---|---|---|---|---|
| `content-security-policy` | ✅ | ✅ | ❌ | ❌ | ❌ | ✅ |
| `x-content-type-options` | ✅ | ✅ | ✅ (CF) | ✅ (CF) | ✅ | ✅ |
| `x-frame-options` | ✅ | ✅ | ❌ | ❌ | ❌ | ✅ |
| `referrer-policy` | ✅ | ✅ | ❌ | ❌ | ❌ | ✅ |
| `permissions-policy` | ✅ | ✅ | ❌ | ❌ | ❌ | ✅ |
| `cross-origin-opener-policy` | ✅ | ✅ | ❌ | ❌ | ❌ | ✅ |
| `cross-origin-resource-policy` | ✅ | ✅ | ❌ | ❌ | ❌ | ✅ |
| `strict-transport-security` | ✅ 182d | ✅ 182d | ✅ 182d | ✅ 182d | ✅ 182d | ✅ 182d |
| `cache-control` | no-store | no-store | no-store | no-cache | public, 3600 | **no-store** |

Other security checks: no secrets/tokens/API keys in HTML or JS (`grep` for `AIza`, `sk-`, `ghp_`,
`AKIA`, `Bearer`, `apiKey`, `secret`, `password` → none); no mixed content; no directory listing
(`/assets/`, `/assets/shots/`, `/evidence/artifacts/` → 404); traversal blocked (`.env`, `.git/config`
→ 400, `%2e%2e` → 404); `POST /` → 405; feedback/device-submit endpoints are rate-limited per IP hash
with a honeypot; no cookies are set. `/__stats__` and `/__security__` correctly 404 without a key.

---

## Appendix E — Copy / brand checks

| Check | Result |
|---|---|
| "Lawnchair" user-visible anywhere | **0 hits** (`grep -rio lawnchair public src` → 0; live pages → 0) |
| "Get a test build" for the launcher | **absent**; only "Test builds are internal…" on `/tools/unbolt-home/` |
| Launcher downloadable | **no** (see Appendix B) |
| Launcher status consistent | **no** — "in production" vs "in development" vs "build in progress" (H-1) |
| Versions consistent | **no** — Orbit 2.4.0/2.1.2/2.1.0; Windows builds stale (B-2) |
| Dates consistent | `versions.json` `updated` 2026-10-28T14:07:59Z is 1 min after the 0.5.0 APK build (14:06Z) — consistent ✅; site copyright 2026 ✅ |
| Footer claim "no binaries, no secrets" | contradicted by `/evidence/artifacts/` (H-4) |

---

## Appendix F — Limitations

- No forms were submitted (would write test data to KV). Endpoint liveness checked with empty/GET
  requests only.
- No authenticated endpoints were probed; no key guessing was attempted.
- `axe` cannot validate WCAG conformance on its own; findings were confirmed against computed styles
  and screenshots. Screen-reader testing (NVDA/Orca) was not performed.
- 200% zoom / text-spacing / RTL / forced-colours modes were not exercised.
- Performance numbers are single-run lab measurements from Melbourne; no CrUX/field data.
- The KV `devices-index` value was inspected only through the public URL, not the KV API.
- Legal assessment of the firmware artefacts (H-4) is out of scope — flagged, not adjudicated.

---

*No files under `src/` or `public/` were modified, nothing was deployed, and no DNS or KV state was
changed during this audit.*
