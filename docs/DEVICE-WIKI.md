# Device Wiki — data quality and enrichment plan

## Current state (2026-10-28)

- 274 devices, 16 brands.
- 5 verified, 269 unverified.
- Missing fields:
  - Android version: 154
  - Kernel: 269
  - SoC: 264
  - Release year: 11
  - Last verified: 269
- Duplicate/overlapping entries exist (e.g. Galaxy S26 Ultra, Z Fold 6 appear twice with different slugs).
- The wiki is strongest on Samsung and Xiaomi, weakest on Nokia/Huawei/OPPO/Vivo/Realme/Tecno.

## What “good” looks like

Every device page should answer:

1. **Identity** — brand, model, codename, model numbers, release date, region variants.
2. **Hardware** — SoC, RAM, storage, display, battery, charging.
3. **Software** — launch Android/One UI, latest known Android/One UI, kernel branch, update status.
4. **Bootloader** — unlockable? official method? carrier restrictions? warranty/Knox caveats.
5. **Root** — known methods (Magisk, KernelSU, APatch), requirements, risks, current status.
6. **Firmware** — model/region codes, download sources, Odin/EDL notes.
7. **Community** — XDA/Telegram/GitHub links, known issues, contributors.
8. **Verification** — who checked it, when, on which firmware, and what was actually tested.

Never mark a device “verified” without a named tester, date, firmware build, and the exact checks performed.

## Enrichment pipeline

`tools/enrich-devices.mjs` fills factual gaps from GSMArena device pages listed in their public sitemap.

```sh
node tools/enrich-devices.mjs \
  --index ../devices-index.json \
  --sitemap ../gsm-phones.xml \
  --out ../devices-enriched.json \
  --cache ../gsm-cache \
  --delay 1500
```

- Only device pages from the official sitemap are fetched (robots.txt allows device pages; `/res.php3` search is disallowed).
- 1.5s delay, cached, identifying user agent.
- Facts only: OS, chipset, release, models, display, battery, memory.
- A `429` is treated as a site-wide stop (Retry-After is honoured); the run keeps enriching from cache and can be resumed.
- Manual review is required before publishing. GSMArena data can be stale or variant-specific.

## Merge policy

- Never overwrite a human-verified value with a scraped value.
- If a field is `—`, fill it from the enrichment.
- If a field conflicts, keep both with a `sources` array and a `conflict` note.
- Add `enrichment.match_score`; **auto-fill requires ≥ 0.75** (brand filter + model-number gate + ±1 release year). 0.55–0.75 is review-only and is never merged automatically.
- Deduplicate by normalized model number first, then by title.
- A non-verified value that fails its validator (e.g. `android: "63986220"`) may be repaired or cleared from enrichment, and the change is recorded as `conflict_type: invalid_value_repaired|invalid_value_cleared`.

## Proposed schema (v2)

```json
{
  "slug": "samsung--galaxy-z-fold-6",
  "title": "Samsung Galaxy Z Fold 6",
  "brand": "Samsung",
  "model_numbers": ["SM-F956B", "SM-F956B/DS", "SM-F956U"],
  "codename": "q6q",
  "released": "2024-07",
  "android_launch": "14",
  "one_ui_launch": "6.1.1",
  "android_latest": "16",
  "one_ui_latest": "8.5",
  "kernel": "6.1",
  "soc": "Snapdragon 8 Gen 3 (SM8650)",
  "ram": "12 GB",
  "storage": "256/512 GB/1 TB",
  "display": "7.6\" 1856x2160 120Hz",
  "battery": "4400 mAh",
  "bootloader": "locked on bit-4 retail; OEM unlock removed",
  "unlock_method": "QFPROM oem_sw_fuse 0xc1 (TZ-only); no public REE path",
  "root_methods": ["KernelSU-Next (temp, GhostLock)", "Magisk (requires unlock)"],
  "root_status": "temporary per-boot root verified",
  "firmware": ["F956BXXU4EZIH", "F956BXXS4DZI1"],
  "known_issues": ["KDP/RKP/DEFEX module guard", "Knox tripped"],
  "sources": [
    "https://www.gsmarena.com/samsung_galaxy_z_fold_6-...",
    "https://github.com/plomens/f956b-bootchain-research"
  ],
  "verified_by": "plomens",
  "last_verified": "2026-10-28",
  "verification_notes": "Bootloader locked; KernelSU live; unlock chain mapped."
}
```

## Roadmap

1. **Deduplicate** the index and generate canonical slugs.
2. **Enrich** all 274 devices with GSMArena facts; flag low-confidence matches.
3. **Verify** the top 30 devices by traffic/interest (Samsung flagships/foldables, Pixel, OnePlus, Xiaomi).
4. **Add firmware** data for Samsung (model/region/CSC) and Xiaomi (fastboot ROMs).
5. **Add root guides** with risk labels and exact commands.
6. **Add a contribution form** that writes a JSON PR, not free-form HTML.
7. **Add freshness badges** and a “last checked” date on every page.
8. **Add a comparison view** (device vs device) and a “will this root?” checker.

## Contribution rules

- One device per PR; include sources and exact firmware build.
- No copied proprietary files; link to official sources.
- No “works for me” without device model, build, and steps.
- Security-sensitive steps need a risk label and a recovery path.
- Use the issue template for new devices; use the JSON schema for edits.
