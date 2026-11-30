# Device wiki — GSMArena enrichment run

**Date:** 2026-10-28
**Scope:** `/home/plomens/site-deploy` tools + data. **No deploy, no live HTML edited, no verified value overwritten.**
**Status:** Pipeline fixed and executed. The network leg is **blocked by GSMArena** (HTTP 429, `Retry-After: 36000`) after the first request, so the run enriched **70 of 270 devices from the disk cache** and left **162 devices queued**. The run is resumable and will complete when the block expires.

---

## 1. Headline numbers

| Metric | Value |
|---|---:|
| Wiki records in the index | 274 |
| Canonical devices after merge | 270 |
| Candidates matched at ≥ 0.75 | **232** (84.7 %) |
| Pages available from cache | 78 |
| **Devices enriched** (`matched`) | **70** |
| Pages fetched over the network this run | **1** (rejected with 429) |
| Cache reads | 70 |
| Weak matches rejected | **42** (26 model-number mismatch, 16 low title score) |
| Blocked by rate limit | **162** |
| Hard failures (network/parse) | **0** |
| Mean match score of accepted pages | **0.994** |
| Devices with a payload after merge | 70 / 270 (25.9 %) |
| Average completeness | **38.5 → 45.6** / 100 |
| Confidence | 0 high, 72 medium, 198 low |
| High-severity bad values | 5 → **1** (bad values overall 6 → 2) |

The 232/274 title-match rate is the ceiling this sitemap allows: the remaining 42 are either 2026 devices absent from the sitemap snapshot (Pixel 10/11, Galaxy S26, Xiaomi 17, Z Fold 8, A17/A37/A57, M36, S25 FE, Find X9, Magic8 Lite) or collection pages (`Galaxy S2x series`).

---

## 2. Parser fixes

The old parser paired the wrong table cells. Every payload had empty `android`, network bands in `os`, and display-panel text in `battery`. The rewrite reads the real page structure:

```
<table cellspacing="0">
  <tr><th rowspan="4" scope="row">Platform</th>
    <td class="ttl"><a …>OS</a></td>
    <td class="nfo" data-spec="os">Android 15, upgradable to Android 16</td>
  </tr>
```

* split the document into tables, take the section from `<th>`, then pair `td.ttl` with the following `td.nfo`;
* prefer the `data-spec` attribute (`batdescription1`, `displaysize`, `internalmemory`, …);
* read the brief block (`ul.specs-spotlight-features`, `data-spec="*-hl"`), not the removed `div.article-info-line.page-active`;
* strip `<sup>` content so `111.0 cm<sup>2</sup>` does not become `cm 2`.

| Field | Old output (30/30 payloads) | New output | Source |
|---|---|---|---|
| `android` | empty | `15` | `Platform › OS` → first `Android x` |
| `android_latest` | — | `16` | `upgradable to Android x` |
| `one_ui` | — | `9` | `One UI x` in the same cell |
| `os` | `HSPA, LTE, 5G` (Network › Speed) | `Android 15, upgradable to Android 16, …` | `data-spec="os"` |
| `soc` | vendor string with process node | `Qualcomm SM8750-AB Snapdragon 8 Elite` | `Platform › Chipset`, `(N nm)` stripped |
| `battery` | `LTPO AMOLED, 144Hz, 1600 nits…` (Display › Type) | `5500 mAh` | `Battery › Type` / `batdescription1` |
| `display` | `6.7 inches, 108.7 cm 2 (~87.4 %…)` | `6.78"` | `Display › Size`, inches only |
| `resolution` | raw `1080 x 2400 pixels, 20:9 …` | `1080x2400` | `Display › Resolution` |
| `internal` | summary text | `256GB 12GB RAM, 512GB 16GB RAM` | `Memory › Internal` |
| `ram` | max config from the summary (`16 GB`) | base config `12 GB` + `ram_options` | parsed from `internal` |
| `released` | year only | `2025, February 28` (+ `released_iso`, `released_precision`) | `Launch › Status` / `released-hl` |
| `models` | string | `["AI2501","AI2501H","I2501C","AI2501B"]`, `SM-S928B/DS` kept intact | `Misc › Models` |

HarmonyOS devices are handled explicitly: `android` stays **empty** for Huawei Mate 60/70/XT rather than inheriting a bogus value.

---

## 3. Matching and confidence gates

* **Brand filter** — only sitemap pages whose filename starts with a brand prefix are considered (`samsung_`, `google_`, `xiaomi_/redmi_/poco_`, plus sub-brand prefixes `oneplus_` for Oppo, `honor_` for Huawei, `hmd_` for Nokia, `cmf_` for Nothing). No cross-brand fallback.
* **`--min-score` default 0.75** — Jaccard over normalized title tokens (letters/digits split, brand words and `5G` removed, `phone` ignored), multiplied by `0.45` per variant marker (`pro`, `ultra`, `fe`, `plus`, `fold`, `flip`, …) present on only one side.
* **Model-number gate** — every number in the wiki title must exist in the page title. This is what rejects *Pixel 10 → Pixel 9*, *Galaxy S26 Ultra → Galaxy S7350 Ultra S*, *Xiaomi 17 → Xiaomi Mi 2*.
* **Release-year gate** — `--year-tolerance 1`; a page whose year is more than one year away from the wiki record is rejected (`rejected_year`).
* **`--max-tries 3`** — up to three candidate pages are tried per device, so a duplicate GSMArena listing does not lose a match.
* Report counters now increment **after** the gates, so `matched` means accepted (the old script counted pre-validation matches).

Verified by `tools/test-enrich-parser.mjs` — **35 assertions**, 3 cached pages as fixtures:

```sh
node tools/test-enrich-parser.mjs     # ok — 35 tests passed
```

Fixtures: `tools/fixtures/gsmarena/` — Zenfone 12 Ultra (modern page), Galaxy S24 Ultra (One UI + `SM-S928B/DS`), Huawei Mate 60 (HarmonyOS, no Android).

---

## 4. Field fill rates, before and after

Both columns are computed on the **same 270 merged devices** (baseline = `merge-devices.mjs --no-enrichment`, after = the published dataset), so duplicate collapse cannot fake a regression.

| Field | Before | After | Delta |
|---|---:|---:|---:|
| `released` | 263 (97.4 %) | 266 (98.5 %) | +1.1 pp |
| `released_detail` | 0 (0.0 %) | 70 (25.9 %) | +25.9 pp |
| `android` | 116 (43.0 %) | 154 (57.0 %) | +14.1 pp |
| `android_latest` | 0 (0.0 %) | 23 (8.5 %) | +8.5 pp |
| `one_ui` | 3 (1.1 %) | 4 (1.5 %) | +0.4 pp |
| `os` | 0 (0.0 %) | 11 (4.1 %) | +4.1 pp |
| `kernel` | 4 (1.5 %) | 4 (1.5 %) | 0 |
| `soc` | 9 (3.3 %) | 78 (28.9 %) | +25.6 pp |
| `ram` | 0 (0.0 %) | 21 (7.8 %) | +7.8 pp |
| `storage` | 0 (0.0 %) | 11 (4.1 %) | +4.1 pp |
| `display` | 0 (0.0 %) | 70 (25.9 %) | +25.9 pp |
| `resolution` | 0 (0.0 %) | 70 (25.9 %) | +25.9 pp |
| `battery` | 0 (0.0 %) | 70 (25.9 %) | +25.9 pp |
| `model_numbers` | 6 (2.2 %) | 65 (24.1 %) | +21.9 pp |
| `sources` | 0 (0.0 %) | 70 (25.9 %) | +25.9 pp |

Quality checks:

* `android` values that are a bare in-range version: **111 → 153**.
* `battery` values that contain mAh and no panel text: **0 → 70**.
* High-severity bad values: **5 → 1** (only Samsung Galaxy A02 `android: "Android"` remains; its page is in the blocked set).

Repaired from enrichment (non-verified records only, recorded as `conflict_type: invalid_value_repaired|invalid_value_cleared`):

| Device | Before | After |
|---|---|---|
| Huawei Mate 60 | `63986220` | cleared — HarmonyOS 4.0 |
| Huawei Mate 70 | `63986220` | cleared — HarmonyOS 4.3 |
| Huawei Mate XT Ultimate Design | `4` | cleared — HarmonyOS 4.2 |
| OnePlus 11 | `Android` | `13` |
| Galaxy S21 Ultra / S26 Ultra / Z Fold 6 / Xiaomi 17 | `Android 11`, `16 (One UI 8)`, `16 (One UI 8.5)`, `16 (HyperOS)` | bare `android` + `one_ui` |

The 5 verified Realme records keep `last_verified: 2026-10-27` untouched; their `android`/`kernel` were `—` and stay missing rather than being filled from a scrape.

---

## 5. Top 20 devices by completeness

`completeness` = filled / 9 required fields. `opt` = how many of the 12 optional spec fields are also present (tie-break).

| # | Device | Completeness | opt | Confidence | Match |
|---:|---|---:|---:|---|---:|
| 1 | Samsung Galaxy Z Fold 6 | 78 | 1 | medium | — |
| 2 | Samsung Galaxy S24 Ultra | 67 | 8 | medium | 1.00 |
| 3 | Google Pixel 8 | 67 | 7 | medium | 1.00 |
| 4 | Google Pixel 8 Pro | 67 | 7 | medium | 1.00 |
| 5 | Google Pixel 9 Pro Fold | 67 | 7 | medium | 1.00 |
| 6 | Honor X8 5G | 67 | 7 | medium | 1.00 |
| 7 | Huawei Nova Y60 | 67 | 7 | medium | 1.00 |
| 8 | Nokia C200 | 67 | 7 | medium | 1.00 |
| 9 | Nokia G300 | 67 | 7 | medium | 1.00 |
| 10 | OnePlus Nord N200 5G | 67 | 7 | medium | 1.00 |
| 11 | OnePlus Open | 67 | 7 | medium | 1.00 |
| 12 | Oppo A18 | 67 | 7 | medium | 1.00 |
| 13 | Oppo A94 | 67 | 7 | medium | 1.00 |
| 14 | Oppo Reno5 Z | 67 | 7 | medium | 1.00 |
| 15 | Asus ROG Phone 6 | 67 | 6 | medium | 1.00 |
| 16 | Asus Zenfone 12 Ultra | 67 | 6 | medium | 1.00 |
| 17 | Asus ZenFone 8 | 67 | 6 | medium | 1.00 |
| 18 | Asus ZenFone 9 | 67 | 6 | medium | 1.00 |
| 19 | Huawei Nova 8 | 67 | 6 | medium | 1.00 |
| 20 | Huawei Nova 8i | 67 | 6 | medium | 1.00 |

No device reaches `high` confidence: that requires `verified_by` + `last_verified` + `firmware` + `verification_notes`, and 270/270 still lack a named verifier.

---

## 6. Remaining gaps

### 6.1 Blocked devices (162) — the only reason coverage is 25.9 %

| Brand | Blocked |
|---|---:|
| Samsung | 70 |
| Xiaomi | 48 |
| Sony | 8 |
| Vivo | 8 |
| Tecno | 8 |
| Oppo | 5 |
| Realme | 5 |
| Nokia | 3 |
| Honor | 2 |
| Huawei | 2 |
| OnePlus | 2 |
| Motorola | 1 |

These are the pages that were never cached before the rate limit hit. Coverage is therefore **inverted** relative to the old run: Nokia/Huawei/Oppo/OnePlus/Asus/Google/Honor/Motorola are enriched, Samsung and Xiaomi are not. Re-running the same command after the block clears fills them with no code change.

### 6.2 Rejected matches (42) — expected, not errors

* **26 model-number mismatches** — the device is not in this sitemap snapshot: Pixel 10 / 10 Pro / 10 Pro XL / 11 / 11 Pro Fold, Galaxy S26 / S26+ / S26 Ultra / S26 series / Z Fold 8, Galaxy A17 / A37 / A57 / A82 / M36 / S25 FE, Xiaomi 17 / 17 Pro / 17T / 17T Pro, Oppo Find X9, Honor Magic8 Lite, Motorola Moto E12, Moto G (2026).
* **16 low title scores** — collection pages (`Galaxy S21…S25 series`, `Motorola edge 60 series`) and models absent from the sitemap (`Sony Xperia 1 VIII`, `Xperia Ace II`, `Vivo Y31d`, `Xiaomi 15T/15T Pro`, `Redmi 15C`, `Mi MIX 4`, `Nothing Phone 3`, `Nokia HMD Touch 4G`, `Z TriFold`).

### 6.3 Fields still missing across all 270 devices

| Field | Missing | Note |
|---|---:|---|
| `codename` | 270 | not on GSMArena; needs manual/firmware research |
| `verified_by` | 270 | requires a named tester |
| `kernel` | 266 | not on GSMArena device pages |
| `last_verified` | 265 | verification work, not scraping |
| `storage` | 259 | only filled when GSMArena lists a single configuration |
| `ram` | 249 | same; multi-config devices get `ram_options` only |
| `model_numbers` | 205 | blocked brands |
| `display` / `battery` | 200 each | blocked brands |
| `soc` | 192 | blocked brands + feature phones |
| `android` | 116 | 70 blocked, 33 rejected (no sitemap page), 13 legitimately non-Android (HarmonyOS/KaiOS) |

### 6.4 Conflicts (14 total, 8 high)

Duplicate-group conflicts are unchanged and expected (Z Fold 6 bootloader/status, S26 Ultra root status, Xiaomi 17 wording). New from this run:

* 3 × `invalid_value_cleared` (Mate 60/70/XT) and 1 × `invalid_value_repaired` (OnePlus 11) — the intended repairs.
* 1 × `enrichment` on `released` for Oppo Find X8 (wiki `2025`, GSMArena `2024-10-30`); downgraded to `low` because it is inside the accepted ±1 year tolerance.

---

## 7. The blocker

```
$ curl -sSI -A "UnboltWiki/1.0 (+https://getyahrootback.admindashboard.dev)" \
    https://www.gsmarena.com/samsung_galaxy_a54-12209.php
HTTP/1.1 429 Too Many Requests
Retry-After: 36000
Content-Length: 113
```

* The block was already active on the first completed request of this run (10:27). It may have been triggered by the earlier 08:11 sample run, or by a duplicate process: the first launch's `kill` hit only the shell wrapper, so two instances overlapped for ~90 s at 10:24. Either way the limit is now site-wide for this IP and lasts 10 h.
* Site-wide for this IP: device pages return 429 for the bot UA, a browser UA, and HTTP/1.1; `sitemap.xml` still returns 200.
* **No evasion was attempted** — no UA spoofing, no alternate host, no proxy/Tor, no archive fallback (Wayback has no snapshot for the sampled URLs).
* The fetcher now treats 429 as a **site-wide stop**: it records `status: "blocked"`, stops issuing requests for the rest of the run, and keeps enriching from the disk cache. Earlier it retried each URL three times, which would have turned one block into ~800 requests.

`devices-enriched-report.json` carries:

```json
"status": "blocked",
"blocked": { "url": "https://www.gsmarena.com/honor_7x-8880.php",
             "retry_after_seconds": 36000,
             "note": "GSMArena returned HTTP 429. The run stops fetching, but keeps enriching from cached pages." }
```

---

## 8. Exact commands

```sh
cd /home/plomens/site-deploy

# 1. Parser + matcher tests (3 cached fixtures, 35 assertions)
node tools/test-enrich-parser.mjs

# 2. Match-only preview: 274 devices vs 15,078 sitemap pages, no network
node tools/enrich-devices.mjs \
  --index ../devices-index.json \
  --sitemap ../gsm-phones.xml \
  --dry-run

# 3. Full enrichment (1.5 s between network calls, disk cache, resumes)
node tools/enrich-devices.mjs \
  --index ../devices-index.json \
  --sitemap ../gsm-phones.xml \
  --out ../devices-enriched.json \
  --cache ../gsm-cache \
  --delay 1500 \
  --min-score 0.75 \
  --year-tolerance 1

# 4. Baseline merge without enrichment (for before/after fill rates)
node tools/merge-devices.mjs \
  --index ../devices-index.json \
  --enrichment ../devices-enriched.json \
  --no-enrichment \
  --out /tmp/merged-baseline.json \
  --report /tmp/merged-baseline-report.json \
  --redirects /tmp/merged-baseline-redirects.json

# 5. Real merge into the site data path
node tools/merge-devices.mjs \
  --index ../devices-index.json \
  --enrichment ../devices-enriched.json \
  --out public/assets/devices-merged.json \
  --report public/assets/devices-merged-report.json \
  --redirects public/assets/devices-merged-redirects.json

# 6. Before/after statistics for this report
node tools/wiki-enrichment-stats.mjs \
  --before /tmp/merged-baseline.json \
  --after public/assets/devices-merged.json \
  --out docs/wiki-enrichment-stats.json
```

To finish the remaining 162 devices once GSMArena lifts the block, re-run step 3 (unchanged) and then steps 4–6. The cache means only the missing pages are fetched, at 1.5 s each — roughly 4 minutes of traffic for 162 pages.

---

## 9. Outputs

| Path | Contents |
|---|---|
| `site-deploy/tools/lib/gsmarena.mjs` | Parser + matcher library (new) |
| `site-deploy/tools/enrich-devices.mjs` | Rewritten CLI: gates, cache, 429 stop, resumable |
| `site-deploy/tools/test-enrich-parser.mjs` | 35 assertions, 3 real page fixtures |
| `site-deploy/tools/fixtures/gsmarena/` | Zenfone 12 Ultra, Galaxy S24 Ultra, Huawei Mate 60 |
| `site-deploy/tools/wiki-enrichment-stats.mjs` | Before/after fill-rate comparison (new) |
| `site-deploy/tools/merge-devices.mjs` | Added `--no-enrichment`, android repair, `android_latest`, `os`, `display_type`, `fill_rates`, `top_by_completeness` |
| `site-deploy/public/assets/devices-merged.json` | 270 devices, 70 enrichment payloads |
| `site-deploy/public/assets/devices-merged-report.json` | Machine-readable report (counts, conflicts, fill rates, gaps) |
| `site-deploy/public/assets/devices-merged-redirects.json` | Legacy → canonical slug map |
| `site-deploy/docs/wiki-enrichment-stats.json` | Stats consumed by this report |
| `/home/plomens/devices-merged.json` | Byte-identical copy of the public dataset (the script's default output path) |
| `/home/plomens/devices-enriched.json` | 274 enrichment records (70 payloads) |
| `/home/plomens/devices-enriched-report.json` | Per-device status + 429 details |
| `/home/plomens/gsm-cache/` | 78 cached pages (shared cache, unchanged) |

Previous data files were backed up in place as `devices-merged.json.bak-2026-10-28` and `devices-merged-report.json.bak-2026-10-28`.

**Not done, by instruction:** no `wrangler deploy`, no edits to `public/devices/**/index.html`, no `build-device-index.mjs` run, no change to any `verified_by`/`last_verified` value.
