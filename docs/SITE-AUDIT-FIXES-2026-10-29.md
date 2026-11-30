# Site audit — remediation (2026-10-29)

Source report: `docs/SITE-AUDIT-2026-10-29.md`. Deployed worker version: `2eaa7821…9ba7`.

## Fixed and verified live

| ID | Fix | Verification |
|----|-----|--------------|
| **B-1** | Device lookup ranks matches (model numbers → slug → title without brand → prefix → substring, then shortest title) instead of returning the first alphabetical hit. Client and `/api/device` share the logic; the client shows “Closest match” plus a verify-the-model warning when the match is not exact. | `Pixel 10` → `google--pixel-10` (exact), `Pixel 8` → `google--pixel-8` (exact), `SM-F956B` → `samsung--galaxy-z-fold-6` (exact); `/devices/plug-in/` shows “Match: Google Pixel 10”. |
| **B-2** | Downloads page rebuilt from `versions.json`; request-time `replaceAll()` version surgery deleted. Orbit is 2.1.2 everywhere. | Live page: PolyQon 0.2.14, module 0.3.3, Hub 0.5.1, RootForge 2.4.0, Orbit 2.1.2; every MD5 matches the served file. |
| **H-1** | Home banner and card say “in development”; the downloads featured card says “in progress” with no download link. | Live `/` and `/downloads/`. |
| **H-2** | `/tools/unbolt-home/` now returns `htmlHeaders()` (CSP, X-Frame-Options, Referrer-Policy, Permissions-Policy, COOP/CORP). | `curl -I` shows all security headers. |
| **H-5** | 301 redirects for the duplicate Fold 6 / S26 Ultra / Xiaomi 17 pages; duplicates removed from `sitemap.xml`; canonical link added to every HTML page. | `curl -I` → 301 to the survivor; sitemap clean. |
| **H-6** | `.content pre { overflow-x: auto }`, `code { overflow-wrap: anywhere }`; CSS version bumped to `?v=42` so browsers drop the old sheet. | 390 px: `pre` scrollWidth 850 / clientWidth 358 with `overflow-x: auto`; page width 390 = viewport. |
| **M-1** | Removed `devices-merged*.json`, reports and `.bak` files from `public/assets/`. | 404. |
| **M-2** | Added `public/assets/og.png` (1200×630). | 200 `image/png`. |
| **M-3** | Canonical link injected into every worker-served HTML page. | `rel="canonical"` present on `/downloads/`, `/about/`, `/evidence/`. |
| **M-4** | Skip link added to `pageShell` and injected into static pages; `<main id="main-content">`. | `class="skip-link"` present; hidden at `left:-9999px` until focused. |
| **M-5** | Device brand buttons get `role="tab"` (JS already maintained `aria-selected`). | `role="tab"` on all 16 buttons. |
| **M-6** | Orbit hero heading is now `<h1>`. | Live page has one h1. |
| **M-7** | Static `.deb` served as `application/vnd.debian.binary-package` with a filename. | `curl -I` confirms. |
| **M-8** | `evidence/artifacts/*` served as `application/octet-stream`. | Header rule in the worker. |
| **M-9** | `/__health__` returns `{ok,service}` unless the `STATS_KEY` is supplied. | Live response minimal. |
| **M-10** | 404 page links `/devices/plug-in/` instead of the JSON endpoint. | Live 404. |
| **M-13** | `public/assets/devices-index.json` synced to the live KV index (274 entries). | MD5 `12eadb92…cd54` both sides. |
| **M-16** | Deleted superseded binaries from `public/downloads/` (old Hub APK, PolyQon 0.2.7/0.3/0.3.0, RootForge 2.1.2/2.3.0). | Old paths 404; current paths 200. |
| **M-17** | PolyQon card carries both app and module MD5; every card has size + MD5. | Live page. |
| **M-18** | Orbit and PolyQon have distinct meta/og descriptions. | Live head. |
| **M-19** | `.dl-card-head` wraps on narrow screens. | 390 px card head stacks. |
| — | Dead `github.com/plomens` links removed/replaced with local pages; `/tools/unbolt-home/` added to `sitemap.xml`. | No `github.com/plomens` in live HTML. |

## Not fixed here (owner / dashboard decision)

- **H-3** Cloudflare injects an inline `challenge-platform` script that the CSP blocks (2 console errors per page, Lighthouse Best Practices 92). Fix requires disabling Bot Fight Mode / JS detections for the zone or a Transform Rule with a nonce. The wrangler token has no zone-settings permission (`9109 Unauthorized`), so this cannot be changed from this machine.
- **H-4** ~14.8 MB of Samsung/Qualcomm firmware blobs remain at `/evidence/artifacts/`. Removing them is a policy call (they are evidence for the research pages and contradict the “no binaries” footer). Recommended: move them out of `public/` and keep hashes + analysis only.
- **M-11** 223 slugs repeat the brand (`samsung--samsung-galaxy-*`). Renaming 223 directories and every inbound link is a data migration, not a code fix; URLs still resolve and the canonical link points at themselves.
- **M-12** Hub `version` is the APK 0.5.1 while the desktop `.deb` is 0.4.2 (separate products); the card labels both.
- **M-14** `www.admindashboard.dev` does not resolve — DNS is outside this repo.
- **M-15** Visit counting still runs on the request path (KV write is awaited for HTML pages). Deferred; it is a latency optimisation, not a bug.
- **M-20** HSTS is 6 months, set at the Cloudflare zone level; no zone permission from here.

## Second pass — team audit (2026-10-29 evening)

Applied from the GetYahRootBack/Unbolt audit guide, with current versions (2.4.2 / launcher 0.12)
instead of the guide's older numbers:

- **SHA-256 everywhere:** `versions.json` is now schema 3 with `apkSha256`/`debSha256`/`exeSha256`
  and `srcTarball`; `build_versions.py` computes SHA-256; every download card shows SHA-256 and no
  MD5 remains.
- **Source availability:** matching source tarballs for Orbit 2.1.2, RootForge 2.4.2, PolyQon 0.2.17
  (app + module), Hub 0.6.0, the site and the research notes, served from R2 at
  `/downloads/src/*.tar.gz`; a GitHub-suspension banner on `/downloads/` explains the mirror status.
  Codeberg setup is documented in `docs/CODEBERG-MIRROR.md` (needs the owner's token).
- **Contradiction fixed:** `/research/oem-unlock-verdict/` now says the unlock routine exists inside
  the compressed UEFI volume and the gate is the QFPROM fuse/TZ check, not missing code.
- **Device rows:** `/about/` now lists the exploit test state (DZI1) and the firmware analysis image
  (EZIH) separately.
- **Payload hashes/logs:** `/research/kernel-root/` carries full SHA-256 for payload and helper, the
  unredacted log hash, and a serial-redacted session log.
- **Device wiki:** `/devices/` loads `devices.js` again (tabs work), has a “Verified only” filter that
  hides 265 stubs and jumps to the first brand with a verified card, and counts are 274 pages /
  5 lab-verified / 269 stubs.
- **Copy:** footer, hero, wiki intro, About manifesto, RootForge/PolyQon cards and the launcher page
  use the grounded wording; the launcher licence is Apache-2.0.
- **Donate:** GitHub Sponsors and the `TBA` crypto addresses removed; Ko-fi/PayPal kept, contact points
  to `/community/`.
- **Nav:** bottom nav labels match the top nav (Log, Device Wiki, Rooting, Android, Downloads) and fit
  at 390 px; the header burger still opens the full menu.
- **Sideload:** the install block now names the APKs it applies to and notes the module needs
  LSPosed/Vector.
- **Early-stage banner:** the homepage says the apps/site are early, complex and still being polished,
  with a link to the feedback form.

Not executable here: creating the Codeberg org/repos (needs the owner's token) and the domain move
(`docs/DOMAIN-MIGRATION.md` is the plan).
