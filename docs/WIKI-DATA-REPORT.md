# Device Wiki — Data Quality Report

> **Partially superseded on 2026-10-28.** §6 (enrichment parser defects) was fixed in
> `tools/lib/gsmarena.mjs` + `tools/enrich-devices.mjs`; see `WIKI-ENRICHMENT-RUN.md`.
> The inventory, duplicate, taxonomy and schema sections below still apply.

**Date:** 2026-10-28
**Scope:** `/home/plomens/devices-index.json` (274 records), `/home/plomens/devices-enriched-test.json` (42 records, 30 enrichment payloads), `/home/plomens/site-deploy/tools/enrich-devices.mjs`, `/home/plomens/site-deploy/tools/merge-devices.mjs`
**Status:** Analysis and tooling only. Nothing was deployed, published, or written to the live site.

---

## 1. Executive summary

The index is a useful inventory but not yet a trustworthy device wiki.

| Finding | Result |
|---|---|
| Raw index records | 274 |
| Canonical devices after dedupe | **270** |
| Duplicate groups | **3** (7 records, 4 removed) |
| Brands | 16 |
| Verified records | 5 (all Realme); **269 unverified** |
| Missing Android version | **154 / 274 (56.2%)** |
| Missing kernel | **269 / 274 (98.2%)** |
| Missing SoC | **264 / 274 (96.4%)** |
| Missing release date | 11 / 274 (4.0%) |
| Missing `last_verified` | 269 / 274 (98.2%) |
| Invalid Android values | **5 high-severity** (`63986220` ×2, `Android` ×2, `4` ×1) |
| Non-canonical Android formats | 4 after dedupe (`Android 11`, `16 (One UI 8)`, `16 (One UI 8.5)`, `16 (HyperOS)`) |
| Year-only release dates | **264 / 270** merged devices |
| Slug mismatches vs brand-once policy | **225 / 274 raw**; 220 / 270 after dedupe |
| Enrichment payloads with usable Android | **0 / 30** |
| Confidence distribution (merged) | 0 high, 36 medium, 234 low |

**Bottom line:** the biggest blockers are not missing long-tail specs. They are (1) a broken enrichment parser that cannot fill Android and would inject display data into the battery field, (2) duplicate pages that make contradictory bootloader/root claims, (3) corrupt Android values, and (4) a slug/brand taxonomy that is inconsistent enough to create duplicate URLs and wrong brand pages. The 5 “verified” records also fail the wiki’s own verification standard because there is no named verifier, firmware build, or verification note.

---

## 2. Inventory

### 2.1 Counts

| Metric | Raw index | After merge |
|---|---:|---:|
| Records / devices | 274 | **270** |
| Brands | 16 | 16 |
| Duplicate groups | 3 | 0 |
| Duplicate records removed | — | 4 |
| Verified (`last_verified` or `verified_by`) | 5 | 5 |
| Unverified | 269 | 265 |
| Average completeness | 3.47 / 7 core fields (49.6%) | **40.9 / 100** (stricter 9-field v2 score) |
| High-confidence devices | — | **0** |
| Medium-confidence devices | — | 36 |
| Low-confidence devices | — | 234 |

### 2.2 Brand distribution

| Brand | Raw | Merged |
|---|---:|---:|
| Samsung | 89 | 86 |
| Xiaomi | 57 | 56 |
| Nokia | 25 | 25 |
| Oppo | 16 | 16 |
| Huawei | 15 | 15 |
| Sony | 10 | 10 |
| Vivo | 9 | 9 |
| Google | 8 | 8 |
| Oneplus | 8 | 8 |
| Tecno | 8 | 8 |
| Honor | 7 | 7 |
| Motorola | 7 | 7 |
| Nothing | 5 | 5 |
| Realme | 5 | 5 |
| Asus | 4 | 4 |
| Meizu | 1 | 1 |

### 2.3 Missing fields

| Field | Raw missing | Merged missing |
|---|---:|---:|
| `android` | 154 | 154 |
| `kernel` | 269 | 266 |
| `soc` | 264 | 232 |
| `released` | 11 | 6 |
| `last_verified` | 269 | 265 |
| `verified_by` | 274 (field absent) | 270 |
| `model_numbers` | 274 (field absent) | 236 |
| `codename` | 274 | 270 |
| `display` | 274 | 240 |
| `battery` | 274 | 270 |
| `sources` | 274 | 240 |
| `firmware` | 274 | 270 |
| `verification_notes` | 274 | 270 |

`bootloader` and `status` are present on all 274 records, but as free text: 20 distinct bootloader strings and 14 distinct status strings. They are not machine-readable and include vague values such as “varies” (86 records) and “mostly locked” (25 records).

### 2.4 Android version distribution (raw)

| Value | Count | Note |
|---|---:|---|
| `—` | 154 | missing |
| `14` | 28 | valid |
| `15` | 27 | valid |
| `13` | 18 | valid |
| `11` | 14 | valid |
| `12` | 12 | valid |
| `16` | 8 | valid |
| `63986220` | 2 | **invalid** |
| `Android` | 2 | **invalid** |
| `4` | 1 | **out of range** (Huawei Mate XT, 2024 device) |
| `10` | 1 | valid (Nokia 1.4, Android 10 Go) |
| `17` | 1 | plausible future (Pixel 11 Pro Fold), needs verification |
| `16 (One UI 8)` | 1 | format issue |
| `15 (One UI 7)` | 1 | format issue |
| `16 (One UI 8.5)` | 1 | format issue |
| `Android 11` | 1 | format issue |
| `Android 16` | 1 | format issue |
| `16 (HyperOS)` | 1 | format issue |

Only 110 of 274 records have a bare numeric Android value.

### 2.5 Release-date precision

- 263 records are year-only (`2021`–`2026`); 11 are empty.
- 0 records have the `YYYY-MM` precision the v2 schema asks for.
- After merge, 264 devices are still year-only and 6 are empty; `released_detail` is present for only 29 devices (from enrichment).

---

## 3. Duplicates

The index has three real duplicate groups. All are the same device under different slugs, not regional variants that deserve separate pages.

| # | Canonical device | Records in group | Surviving slug | Conflicts found |
|---|---|---|---|---|
| 1 | Samsung Galaxy S26 Ultra | `samsung--galaxy-s26-ultra`, `samsung--samsung-galaxy-s26-ultra` | `samsung--galaxy-s26-ultra` | Android format (`16 (One UI 8)` vs `Android 16`); bootloader wording; **root status: “not rooted — no public method” vs “Magisk / KernelSU after unlock”** |
| 2 | Samsung Galaxy Z Fold 6 | `samsung--galaxy-z-fold-6`, `samsung--galaxy-z-fold-6-bit2`, `samsung--samsung-galaxy-z-fold-6` | `samsung--galaxy-z-fold-6` | **Android 16 / 15**; kernel format; **bootloader locked vs unlockable**; **root temp/per-boot vs persistent** |
| 3 | Xiaomi 17 | `xiaomi--17`, `xiaomi--xiaomi-17` | `xiaomi--17` | Android format (`16 (HyperOS)` vs `16`); bootloader method; root status wording |

**Result:** 7 records collapse to 3 devices; 4 duplicate records removed.

### 3.1 Why the Z Fold 6 case matters

The three Z Fold 6 records describe different firmware states:

- `samsung--galaxy-z-fold-6` — Android 16 / One UI 8.5, kernel 6.1.145, bootloader **locked**, root **temp/per-boot KernelSU-Next**.
- `samsung--galaxy-z-fold-6-bit2` — Android 15 / One UI 7, bootloader **unlockable**, root **persistent Magisk**.
- `samsung--samsung-galaxy-z-fold-6` — Android 15, no SoC, generic “varies” bootloader.

Flattening this to one `bootloader` and one `status` string would be wrong. The merge keeps the canonical record’s values (locked, temp root) and preserves the bit-2 claims in `conflicts[]`. The schema should eventually model this as `variants[]` keyed by firmware build, not as a single value (see §10).

### 3.2 Conflicts after merge

The merge produced **10 conflicts**: 4 high, 3 medium, 3 format-only.

| Device | Field | Severity | Values |
|---|---|---|---|
| Galaxy S26 Ultra | `status` | high | `not rooted — no public method` / `Magisk / KernelSU after unlock` |
| Galaxy Z Fold 6 | `android` | high | `16 (One UI 8.5)` / `15 (One UI 7)` / `15` |
| Galaxy Z Fold 6 | `bootloader` | high | `locked…` / `unlockable…` / `varies…` |
| Galaxy Z Fold 6 | `status` | high | `temp root (per-boot) — KernelSU-Next` / `rooted — Magisk (persistent)` / `Magisk / KernelSU after unlock` |
| Galaxy S26 Ultra | `bootloader` | medium | `locked — One UI 8 removed…` / `varies — the OEM-unlock toggle was removed…` |
| Xiaomi 17 | `bootloader` | medium | `unlockable (Mi Unlock; public GBL chain…)` / `unlockable via Mi account` |
| Xiaomi 17 | `status` | medium | `rootable after unlock` / `Magisk / KernelSU after unlock` |
| Galaxy S26 Ultra | `android` | low (format) | `16 (One UI 8)` / `Android 16` |
| Galaxy Z Fold 6 | `kernel` | low (format) | `6.1.x` / `6.1.x (6.1.145 on current firmware)` |
| Xiaomi 17 | `android` | low (format) | `16 (HyperOS)` / `16` |

---

## 4. Bad values and format issues

### 4.1 High-severity bad values

| Device | Field | Value | Problem | Suggested action |
|---|---|---|---|---|
| Huawei Mate 60 | `android` | `63986220` | not a version; looks like a build/date fragment | replace with verified HarmonyOS/Android base version |
| Huawei Mate 70 | `android` | `63986220` | same | same |
| Huawei Mate XT Ultimate Design | `android` | `4` | Android 4 is from 2011; this is a 2024 device | verify HarmonyOS 4.x and record it as `one_ui`/OS, not Android 4 |
| OnePlus 11 | `android` | `Android` | no version number | add launch/latest Android (13/14) |
| Samsung Galaxy A02 | `android` | `Android` | no version number | add Android 10/11 Go |

### 4.2 Non-canonical but parseable

| Device | Value | Fix |
|---|---|---|
| Samsung Galaxy S21 Ultra | `Android 11` | store `11` in `android` |
| Samsung Galaxy S26 Ultra | `16 (One UI 8)` | store `16` in `android`, `8` in `one_ui` |
| Samsung Galaxy Z Fold 6 | `16 (One UI 8.5)` | store `16` + `8.5` |
| Xiaomi 17 | `16 (HyperOS)` | store `16` + `HyperOS` |

### 4.3 Precision and vagueness

- 264 / 270 merged devices have a year-only `released` value; 6 are empty.
- Google Pixel 10 Pro has `kernel: "6.x"`; the rest of the kernel data is either missing (266) or a branch string.
- No SoC field currently contains display/battery junk, but the enrichment parser would inject it if trusted (see §6).

### 4.4 Verification values

The 5 records with `last_verified: "2026-10-27"` are:

- Realme 8
- Realme C21
- Realme C30
- Realme GT
- Realme Narzo 30 Pro

All five still have `android: "—"`, `kernel: "—"`, no `model_numbers`, and **no `verified_by`**. There is no `firmware` or `verification_notes` field in the index at all. Under the documented rule (“never mark a device verified without a named tester, date, firmware build, and the exact checks performed”), these are **not auditable verifications**. They should be treated as “partially verified” until a verifier, firmware, and check list are added.

---

## 5. Title, slug, brand, and granularity issues

### 5.1 Slug policy is split

| Pattern | Count | Example |
|---|---:|---|
| Brand repeated in slug (`brand--brand-...`) | **223 / 274** | `samsung--samsung-galaxy-z-fold-6` |
| Brand once (`brand--model`) | 51 / 274 | `samsung--galaxy-z-fold-6` |
| Matches documented brand-once canonical slug | 49 / 274 | `xiaomi--17` |
| Does not match canonical slug | **225 / 274** | `asus--asus-zenfone-12-ultra` |

The documented schema example is `samsung--galaxy-z-fold-6` (brand once). The index is 81% brand-twice, so a naive “canonicalize all slugs” change would break 225 URLs. The merge script therefore keeps the surviving `slug` stable, adds a `canonical_slug`, and emits a redirect map. Do not switch the live URL scheme without 301s.

### 5.2 “Plus” models lose the plus

Five records have a `+` in the title but a slug that drops it:

| Title | Current slug | Canonical slug |
|---|---|---|
| Samsung Galaxy S22+ | `samsung--samsung-galaxy-s22` | `samsung--galaxy-s22-plus` |
| Samsung Galaxy S23+ | `samsung--samsung-galaxy-s23` | `samsung--galaxy-s23-plus` |
| Samsung Galaxy S24+ | `samsung--samsung-galaxy-s24` | `samsung--galaxy-s24-plus` |
| Samsung Galaxy S25+ | `samsung--samsung-galaxy-s25` | `samsung--galaxy-s25-plus` |
| Samsung Galaxy S26+ | `samsung--samsung-galaxy-s26` | `samsung--galaxy-s26-plus` |

The current slugs imply the base S22/S23/S24/S25/S26, which do not exist as separate records. This is a future slug-collision bug: adding the base model would collide with the Plus page.

### 5.3 Collection pages modelled as devices

Seven records are umbrella pages, not single devices:

- Samsung Galaxy S21 series
- Samsung Galaxy S22 series
- Samsung Galaxy S23 series
- Samsung Galaxy S24 series
- Samsung Galaxy S25 series
- Samsung Galaxy S26 series
- Motorola edge 60 series

These should be collection pages that aggregate the individual devices, or be removed from the device index. They distort counts and duplicate detection.

### 5.4 Brand misattribution

Seven high-severity cases:

| Current brand | Title | Should be |
|---|---|---|
| Huawei | Huawei Honor Magic 6 Pro | Honor |
| Oppo | Oppo OnePlus Nord CE 3 5G | OnePlus |
| Oppo | Oppo OnePlus Nord CE4 | OnePlus |
| Nokia | Nokia HMD 100 | HMD |
| Nokia | Nokia HMD Barbie Phone | HMD |
| Nokia | Nokia HMD Pulse | HMD |
| Nokia | Nokia HMD Touch 4G | HMD |

There are 27 additional low-severity sub-brand cases (`Xiaomi Poco …`, `Xiaomi Redmi …`, `Xiaomi Black Shark …`). Those may be intentional parent-brand grouping, but the title/brand split should be explicit (`brand: Poco`, `parent: Xiaomi`) rather than ambiguous.

### 5.5 Casing and naming inconsistencies

- `Asus ZenFone 8` vs `Asus Zenfone 12 Ultra` / `Asus Zenfone 9`.
- `Xiaomi POCO X3 Pro` vs `Xiaomi Poco F3` / `Poco F4` / `Poco M5`.
- `Xiaomi MIX Fold 2` / `MIX Fold 3` vs `Xiaomi Mix Fold 4`.
- `Motorola edge 60 series` vs `Motorola Edge 20` / `Edge 50 Neo`.
- Brand field `Oneplus` vs title `OnePlus`; brand field `Vivo` vs title `vivo V50`.
- Two exact duplicate titles: `Samsung Galaxy S26 Ultra` (×2), `Xiaomi 17` (×2).

These are cosmetic individually, but they break exact-match grouping and search.

---

## 6. Enrichment pipeline defects

The 30-device enrichment sample is **not safe to merge as-is**. The parser reads the right page but the wrong table cells.

### 6.1 Parser failures (30 / 30 payloads)

| Field | Observed | Correct value | Cause |
|---|---|---|---|
| `android` | empty in **30 / 30** | e.g. Android 14 | `tdValue(html, "OS")` does not capture the Platform/OS row |
| `os` | `HSPA, LTE, 5G` in **30 / 30** | e.g. `Android 14, up to 16` | regex matches the Network/Speed cell instead of the OS cell |
| `battery` | `LTPO OLED, 120Hz, 1600 nits…` in **30 / 30** | e.g. `5050 mAh` | `tdValue(html, "Type")` matches the **Display Type** row before the Battery Type row |
| `ram` | max RAM from the summary (e.g. `16 GB` for Zenfone 8) | base/variant RAM | summary text is the maximum configuration, not device-specific |
| `display` | `6.7 inches, 108.7 cm 2 (~87.4%…)` | `6.7"` | superscript `<sup>2</sup>` stripped, leaving “cm 2” |

Consequences:

- The pipeline cannot fill the largest gap (Android version) at all.
- If `battery` were trusted, 30 devices would get display-panel text in a battery field.
- `ram` and `storage` are ambiguous for 17 and 24 of 30 payloads respectively; the merge script records them as `ram_options` / `storage_options` instead of a single value.

### 6.2 Match and reporting issues

- The script default is `--min-score 0.75`, but `DEVICE-WIKI.md` says “reject matches below 0.55”. Pick one policy: 0.75 for auto-fill, 0.55 only for human review candidates.
- `report.matched` is incremented before the year/model-number validation, so it reports “matched” even for records that are later rejected. In the sample, `matched: 30` / `fetched: 30` / `weak: 12` is easy to misread as “30 accepted, 12 weak”; the 12 weak are pre-fetch rejects, and the 30 payloads are the accepted set.
- The pipeline does not deduplicate before enrichment. Duplicate records can be enriched independently and then disagree.
- `released` is truncated to a year (`specs.released.match(/([0-9]{4})/)`), losing the month/day that GSMArena provides.
- `models` stays inside `enrichment`; it is never promoted to top-level `model_numbers`.
- The pipeline writes `battery`, `display`, `ram`, etc. only inside `enrichment`, so the live device schema never receives them.

### 6.3 Coverage bias

The 30 payloads cover only six brands:

| Brand | Payloads |
|---|---:|
| Huawei | 12 |
| Honor | 7 |
| Asus | 4 |
| Google | 3 |
| Motorola | 3 |
| Meizu | 1 |
| **Samsung** | **0** |
| **Xiaomi** | **0** |
| OnePlus / Oppo / Vivo / Nokia / Realme / Sony / Tecno / Nothing | **0** |

The two largest and least complete sections — Samsung (89 records) and Xiaomi (57) — are completely absent from the enrichment sample. The 12 rejected matches include all five Pixel 10/11 records, Honor Magic8 Lite, Huawei Pura 80, Huawei Honor Magic 6 Pro, and four Motorola devices.

---

## 7. Canonical merge algorithm

Implemented in `/home/plomens/site-deploy/tools/merge-devices.mjs`.

### 7.1 Key order

1. **Normalized model number (authoritative).**
   - Uppercase, remove spaces and punctuation.
   - Samsung family key: `SM-<letter><3 digits>` → `SM<letter><3 digits>` (e.g. `SM-F956B/DS` → `SMF956`).
   - Motorola family key: `XT<4 digits>` → `XT<4 digits>` (e.g. `XT2143-1` → `XT2143`).
   - Pixel key: `G` + 4 alphanumerics, exact.
   - Model keys come from `model_numbers`, the title (e.g. `(SM-F956B)`), and `enrichment.models`.
   - Union-find merges every record sharing a key, **but only if the brand matches and the title Jaccard similarity is ≥ 0.75**. This guard prevents a bad GSMArena model list from merging `Galaxy S24` with `Galaxy S24 FE` or `A06` with `A06 5G`.
2. **Canonical title key.**
   - Brand + title with model/bit/firmware qualifiers removed.
   - `5G`, `4G`, `Plus`, `Pro`, `Ultra`, `FE`, `Note`, and model years are **preserved**.
   - `+` normalizes to `plus`, punctuation to spaces.
   - This merges the three Z Fold 6 records and the S26 Ultra / Xiaomi 17 pairs without merging distinct variants.

### 7.2 Precedence and fill-only-missing

1. A value from a record with `verified_by` or `last_verified` always wins.
2. Otherwise the canonical (most complete) record’s value wins. Duplicates often represent firmware states, not a majority vote.
3. If the canonical record has no value, the most common duplicate value is used.
4. Enrichment is applied **only to missing fields**. It never overwrites an existing index value.
5. `last_verified` takes the most recent date in the group.
6. `model_numbers`, `sources`, `firmware`, `known_issues`, and `root_methods` are unioned, not replaced.

### 7.3 Conflicts

Every disagreement is kept in `conflicts[]`:

```json
{
  "field": "bootloader",
  "severity": "high",
  "conflict_type": "duplicate",
  "reason": "duplicate records disagree",
  "kept": "locked — One UI 8 builds ship without the OEM-unlock toggle",
  "kept_source": "index:samsung--galaxy-z-fold-6",
  "values": [
    { "value": "unlockable — OEM-unlock toggle present", "source": "index:samsung--galaxy-z-fold-6-bit2", "slug": "samsung--galaxy-z-fold-6-bit2", "verified": false },
    { "value": "locked — One UI 8 builds ship without the OEM-unlock toggle", "source": "index:samsung--galaxy-z-fold-6", "slug": "samsung--galaxy-z-fold-6", "verified": false }
  ]
}
```

Severity rules:

- `android`: high if major versions differ; low if only the format differs.
- `bootloader`: high if one record says locked and another says unlockable; medium if both say unlockable but the method differs.
- `status`: high if one says not rooted and another says rooted, or if temp/per-boot and persistent are both claimed.
- `released`: high if years differ; low if only month precision differs.
- `soc` / `kernel`: medium unless one value contains the other.

### 7.4 Data quality fields

Every merged device gets:

```json
"data_quality": {
  "completeness": 78,
  "completeness_scale": "9 required fields, equal weight",
  "missing_fields": ["last_verified", "verified_by"],
  "missing_optional": ["codename", "ram", "storage", "battery", "sources", "firmware", "verification_notes"],
  "confidence": "medium",
  "verified": false,
  "verification_complete": false,
  "review_required": true,
  "issue_count": 4,
  "high_issue_count": 1,
  "issue_codes": ["android_format", "conflict_high", "released_year_only", "unverified"],
  "issues": [ ... ],
  "conflict_count": 4,
  "high_conflict_count": 3,
  "source_count": 0,
  "last_verified": null,
  "enrichment_match": null,
  "rejected_enrichment_fields": []
}
```

- **Completeness** = filled / 9 required fields: `released`, `android`, `kernel`, `soc`, `bootloader`, `status`, `model_numbers`, `last_verified`, `verified_by`.
- **High confidence** requires complete verification (`verified_by` + `last_verified` + `firmware` + `verification_notes`), ≥75% completeness, and no high-severity conflict.
- **Medium** = ≥55% completeness, or verified with ≥45% completeness; downgraded to low if a high conflict exists and completeness is <65%.
- Current result: **0 high, 36 medium, 234 low**.

### 7.5 Slug policy

- `slug` is the surviving record’s existing slug. It is stable for current links.
- `canonical_slug` is the documented brand-once slug (`samsung--galaxy-z-fold-6`).
- `legacy_slugs` lists the other duplicate slugs.
- `devices-merged-redirects.json` maps every legacy/non-canonical slug to the canonical slug. Do not change the live URL scheme until the redirects are deployed and tested.

### 7.6 Usage

```sh
cd /home/plomens/site-deploy
node tools/merge-devices.mjs \
  --index ../devices-index.json \
  --enrichment ../devices-enriched-test.json \
  --out ../devices-merged.json \
  --report ../devices-merged-report.json \
  --redirects ../devices-merged-redirects.json
```

Defaults are relative to the script, so `node tools/merge-devices.mjs` also works. The script writes:

- `/home/plomens/devices-merged.json` — 270 merged devices.
- `/home/plomens/devices-merged-report.json` — counts, duplicate groups, conflicts, bad values, missing-field counts, priority queue, enrichment diagnostics.
- `/home/plomens/devices-merged-redirects.json` — legacy slug → canonical slug map.

**The merge is not a publish step.** Review `devices-merged-report.json` and resolve high-severity conflicts before any deploy.

---

## 8. Top 20 priority devices to verify

This is an editorial queue, ordered by user impact and data integrity, not by traffic data. The script’s heuristic ranking is in `devices-merged-report.json`; this list adds the corrupt-value and taxonomy cases that a pure popularity score would miss.

| # | Device | Why now | What to verify / fix |
|---:|---|---|---|
| 1 | Samsung Galaxy S26 Ultra | Duplicate group; contradictory root status; missing release date and model numbers | Confirm bootloader/root by firmware; add SM-S938 model numbers, release date, and the One UI 8 status |
| 2 | Samsung Galaxy Z Fold 6 | 3-way duplicate; locked vs unlockable; temp vs persistent root | Split by firmware variant (`bit 2` vs One UI 8); add SM-F956B/DS/U; document the unlock path per build |
| 3 | Xiaomi 17 | Duplicate group; Mi Unlock vs Mi account; missing model numbers | Confirm the GBL/Mi Unlock state, add model numbers, and record HyperOS version separately |
| 4 | Huawei Mate 60 | Android `63986220` | Replace with verified HarmonyOS/Android base version |
| 5 | Huawei Mate 70 | Android `63986220` | Same |
| 6 | Huawei Mate XT Ultimate Design | Android `4` (2011 version on a 2024 device) | Verify HarmonyOS 4.x; record it as OS/skin, not Android 4 |
| 7 | OnePlus 11 | Android `Android`; missing release date | Add Android 13/14 launch/latest |
| 8 | Samsung Galaxy A02 | Android `Android` | Add Android 10/11 Go |
| 9 | Samsung Galaxy S21 Ultra | `Android 11` format; missing release/SoC/kernel | Normalize to `11`; fill Snapdragon 888 and kernel branch |
| 10 | Google Pixel 10 Pro | Missing release; kernel `6.x`; no enrichment match | Add 2025-08 release, Tensor G5, kernel branch |
| 11 | Google Pixel 10 Pro XL | Missing Android/SoC/kernel; rejected enrichment | Re-run enrichment with a correct match; add Tensor G5 |
| 12 | Google Pixel 10 | Missing Android/SoC/kernel; rejected enrichment | Same |
| 13 | Google Pixel 11 Pro Fold | Android `17`; missing SoC/kernel; future device | Confirm release status and Android 17 claim |
| 14 | Google Pixel 11 | Missing Android/SoC/kernel; rejected enrichment | Same |
| 15 | Samsung Galaxy S26+ | Slug drops `+`; collision risk with a future base S26 | Fix slug/redirect before adding the base model |
| 16 | Samsung Galaxy S22+ | Slug drops `+` (same for S23+/S24+/S25+) | Fix all five Plus slugs together |
| 17 | Honor Magic 6 Pro | Misbranded as Huawei | Move to Honor; keep parent relationship if desired |
| 18 | OnePlus Nord CE 3 5G | Misbranded as Oppo (also CE4) | Move to OnePlus |
| 19 | Nokia HMD Pulse | Misbranded as Nokia (also HMD 100/Barbie/Touch 4G) | Move to HMD |
| 20 | Realme 8 | “Verified” without verifier/firmware; missing Android/kernel | Add `verified_by`, firmware, checks; same for C21/C30/GT/Narzo 30 Pro |

**Next 10:** Samsung Galaxy S26 series, Motorola edge 60 series, Xiaomi 17 Pro, Pixel 9 Pro Fold, Galaxy Z Fold 8, Galaxy S25 Ultra, Galaxy S24 Ultra, Galaxy S22 Ultra, Galaxy Z Flip 7, OnePlus Nord CE4.

---

## 9. Proposed contribution workflow

### 9.1 Intake

- One device per PR. Use a JSON file, not free-form HTML.
- Required for a new device: `brand`, `title`, `model_numbers`, `released` (`YYYY-MM`), `android_launch`, `soc`, `bootloader`, `status`, `sources` (at least one official/community URL), `verified_by`, `last_verified`.
- Required for a root/bootloader edit: `firmware` build, region/CSC, exact commands or checks, risk label, and recovery path.
- No copied proprietary firmware or paywalled files; link to official sources.

### 9.2 CI gates (block merge on failure)

1. **Schema validation** against the v2/v3 JSON schema.
2. **Canonical-key duplicate check** — model number first, title second. Fail if a new record matches an existing canonical key.
3. **Value validators**:
   - `android`: bare `^\d{1,2}(\.\d+)?$`, 7–20.
   - `released`: `YYYY-MM` (or `YYYY` only with `released_precision: "year"`).
   - `kernel`: `major.minor` or `major.minor.patch`, not `6.x`.
   - `soc`: reject `mAh`, `AMOLED`, `Hz`, `nits`, `GB RAM`.
4. **Source check** — URL is reachable or archived; no search-result pages.
5. **Verification completeness** — if `verified: true`, require `verified_by`, `last_verified`, `firmware`, and `verification_notes`/`checks`.
6. **No silent overwrite** — a change to a verified field must include `supersedes` and a reason; otherwise the PR is rejected.
7. **Slug check** — new slugs must follow the brand-once policy; existing slugs are immutable without a redirect entry.

### 9.3 Review

- One reviewer for specs; **two reviewers for bootloader/root/unlock claims**.
- Reviewer must be able to reproduce the claim from the PR’s firmware, model, and commands.
- “Works for me” is not evidence. Require device model, build, region, steps, and observed result.
- Security-sensitive steps need a risk label (`low`/`medium`/`high`) and a recovery path (EDL/DFU/stock firmware link).

### 9.4 Verification record

Every verified page should carry:

```json
{
  "verified_by": "plomens",
  "last_verified": "2026-10-28",
  "firmware": "F956BXXU4EZIH",
  "region": "EUX",
  "checks": [
    "OEM unlock toggle absent",
    "fastboot oem unlock rejected",
    "KernelSU-Next temp root boot tested",
    "stock firmware restored"
  ],
  "verification_notes": "Bootloader locked on bit-4 retail; temp root only; Knox tripped."
}
```

### 9.5 Merge and publish

1. Run `node tools/merge-devices.mjs` with the updated index and enrichment.
2. Inspect `devices-merged-report.json`:
   - new duplicate groups,
   - high-severity conflicts,
   - bad values,
   - devices below the completeness gate.
3. Resolve conflicts by adding a firmware variant or a note; do not pick a winner silently.
4. If slugs changed, deploy the redirects and test them before switching canonical URLs.
5. Publish with a changelog entry and a rollback path.
6. Never auto-publish enrichment output. It is a candidate source, not a verified source.

### 9.6 Freshness policy

| Tier | Examples | Re-verify |
|---|---|---|
| Top 50 / current flagships | S26 Ultra, Z Fold 6, Pixel 10/11, Xiaomi 17 | every 90 days |
| Active midrange | Galaxy A5x, Redmi Note, Nord | every 180 days |
| Archive / EOL | 2021 and older | every 365 days |

Show `fresh: ok | stale | unknown` and the `last_verified` date on every page. `unknown` is not a substitute for a date.

### 9.7 Conflict escalation

- Two named testers disagree → add a `variants[]` entry keyed by firmware/model/region; do not flatten.
- Scraped value disagrees with a verified value → keep the verified value, record the scraped value in `conflicts[]`, and lower confidence only if the conflict is material.
- No verifier → `confidence: low`, `review_required: true`, and no “verified” badge.

### 9.8 Quality targets (next 30 days)

- 0 invalid Android values.
- 0 duplicate canonical keys.
- 100% of “verified” pages have verifier + date + firmware + checks.
- ≥60% completeness for the top 100 devices.
- ≥90% of the top 50 verified within 90 days.
- 0 unresolved high-severity conflicts older than 14 days.
- 0 pages with a `series` title in the device index.

---

## 10. Schema v3 recommendations

The current schema cannot represent the data the wiki actually needs. Recommended additions:

```json
{
  "slug": "samsung--galaxy-z-fold-6",
  "canonical_slug": "samsung--galaxy-z-fold-6",
  "legacy_slugs": ["samsung--samsung-galaxy-z-fold-6"],
  "title": "Samsung Galaxy Z Fold 6",
  "brand": "Samsung",
  "parent_brand": null,
  "model_numbers": ["SM-F956B", "SM-F956B/DS", "SM-F956U"],
  "codename": "q6q",
  "released": "2024-07",
  "released_detail": "2024-07-24",
  "android_launch": "14",
  "android_latest": "16",
  "one_ui_launch": "6.1.1",
  "one_ui_latest": "8.5",
  "kernel": "6.1.145",
  "soc": "Snapdragon 8 Gen 3 (SM8650)",
  "variants": [
    {
      "firmware": "F956BXXU4EZIH",
      "region": "EUX",
      "bootloader": "locked",
      "root_status": "temp root (per-boot) — KernelSU-Next",
      "verified_by": "plomens",
      "last_verified": "2026-10-28"
    },
    {
      "firmware": "F956BXXS2DZI1",
      "region": "EUX",
      "bootloader": "unlockable",
      "root_status": "rooted — Magisk (persistent)",
      "verified_by": "plomens",
      "last_verified": "2026-09-14"
    }
  ],
  "verification": {
    "verified_by": "plomens",
    "last_verified": "2026-10-28",
    "firmware": "F956BXXU4EZIH",
    "region": "EUX",
    "checks": ["..."],
    "notes": "..."
  },
  "sources": [
    { "url": "https://...", "type": "official", "retrieved_at": "2026-10-28" },
    { "url": "https://...", "type": "community", "retrieved_at": "2026-10-28" }
  ]
}
```

Key changes:

1. **`variants[]`** for firmware/model/region-specific bootloader and root state. This is the correct fix for Z Fold 6 and S26 Ultra conflicts.
2. **Split `android`** into `android_launch` / `android_latest` and `one_ui_launch` / `one_ui_latest`. Never store `"16 (One UI 8)"` in one field.
3. **`released` = `YYYY-MM`** plus `released_detail` for the exact day.
4. **`verification` object** with named verifier, firmware, region, checks, and notes.
5. **`sources` objects** with type and retrieval date, not bare URL strings.
6. **`parent_brand`** for Poco/Redmi/Black Shark-style relationships.
7. **`canonical_slug` + `legacy_slugs`** so URL migration is explicit and reversible.

---

## Appendix A — Reproduce

```sh
cd /home/plomens/site-deploy
node tools/merge-devices.mjs \
  --index ../devices-index.json \
  --enrichment ../devices-enriched-test.json \
  --out ../devices-merged.json \
  --report ../devices-merged-report.json \
  --redirects ../devices-merged-redirects.json
```

Expected dry-run counts with the current files:

- 274 index records → 270 devices.
- 3 duplicate groups; 4 duplicate records removed.
- 10 conflicts: 4 high, 3 medium, 3 format-only.
- 10 bad values: 5 high, 5 low.
- 264 year-only release dates.
- 0 high-confidence devices; 36 medium; 234 low.
- 30 / 30 enrichment payloads with empty `android`, network-band `os`, and display-text `battery`.
- 224 redirect entries (220 canonical slug migrations + 4 merged duplicate slugs).

## Appendix B — Files

| Path | Purpose |
|---|---|
| `/home/plomens/site-deploy/tools/merge-devices.mjs` | Merge/dedupe/enrichment script (source of truth) |
| `/home/plomens/site-deploy/docs/WIKI-DATA-REPORT.md` | This report |
| `/home/plomens/devices-merged.json` | Output written when the script runs (270 devices) |
| `/home/plomens/devices-merged-report.json` | Output written when the script runs |
| `/home/plomens/devices-merged-redirects.json` | Output written when the script runs |

The dry-run counts in this report were validated against the current 274-record index and 30-payload enrichment sample by replaying the merge algorithm. The generated JSON files are intentionally not committed or published; run the command in Appendix A to produce them locally.

No deployment, publish, or live-site edit was performed.
