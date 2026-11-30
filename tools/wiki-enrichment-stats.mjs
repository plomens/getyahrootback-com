#!/usr/bin/env node
/**
 * Compare a merged device dataset before and after GSMArena enrichment.
 *
 *   node tools/wiki-enrichment-stats.mjs \
 *     --before /tmp/merged-baseline.json \
 *     --after  ../public/assets/devices-merged.json \
 *     --out    ../docs/wiki-enrichment-stats.json
 *
 * Both inputs must be produced by merge-devices.mjs from the same index, one
 * with --no-enrichment (before) and one with the enrichment payload (after).
 * Comparing merged-to-merged keeps the denominator identical (270 devices),
 * so a field cannot appear to regress just because duplicate records collapsed.
 */
import fs from "node:fs";
import path from "node:path";

const args = Object.fromEntries(
  process.argv.slice(2).reduce((acc, cur, i, arr) => {
    if (cur.startsWith("--")) acc.push([cur.slice(2), arr[i + 1]]);
    return acc;
  }, [])
);

const BEFORE = args.before;
const AFTER = args.after;
const OUT = args.out || "";

if (!BEFORE || !AFTER) {
  console.error("usage: wiki-enrichment-stats.mjs --before <json> --after <json> [--out <json>]");
  process.exit(1);
}

const MISSING = new Set(["", "—", "–", "-", "n/a", "na", "unknown", "tbd", "null", "undefined"]);
const isMissing = (value) => {
  if (value === undefined || value === null) return true;
  if (Array.isArray(value)) return value.filter((v) => !isMissing(v)).length === 0;
  if (typeof value === "string") return MISSING.has(value.trim().toLowerCase());
  return false;
};

const before = JSON.parse(fs.readFileSync(BEFORE, "utf8"));
const after = JSON.parse(fs.readFileSync(AFTER, "utf8"));

const FIELDS = [
  "released",
  "released_detail",
  "android",
  "android_latest",
  "one_ui",
  "os",
  "kernel",
  "soc",
  "ram",
  "storage",
  "display",
  "resolution",
  "battery",
  "model_numbers",
  "sources",
];

const bySlug = new Map(after.map((device) => [device.slug, device]));

const fill = (devices, field) => {
  const filled = devices.filter((device) => !isMissing(device[field])).length;
  return { filled, total: devices.length, rate: Number((filled / devices.length).toFixed(4)) };
};

const validAndroid = (value) => /^\d{1,2}(?:\.\d+)?$/.test(String(value || "")) && Number(value) >= 7 && Number(value) <= 20;
const validBattery = (value) => /\d[\d,]*\s*mAh/i.test(String(value || "")) && !/\b(AMOLED|OLED|LCD|Hz|nits)\b/i.test(String(value || ""));

const fields = {};
for (const field of FIELDS) {
  const beforeFill = fill(before, field);
  const afterFill = fill(after, field);
  fields[field] = {
    before: beforeFill,
    after: afterFill,
    delta_filled: afterFill.filled - beforeFill.filled,
    delta_rate: Number((afterFill.rate - beforeFill.rate).toFixed(4)),
  };
}

const androidBefore = before.filter((device) => validAndroid(device.android)).length;
const androidAfter = after.filter((device) => validAndroid(device.android)).length;
const batteryBefore = before.filter((device) => validBattery(device.battery)).length;
const batteryAfter = after.filter((device) => validBattery(device.battery)).length;

const completeness = (devices) =>
  Number((devices.reduce((sum, device) => sum + (device.data_quality?.completeness || 0), 0) / Math.max(devices.length, 1)).toFixed(1));

const OPTIONAL_SCORE_FIELDS = [
  "released_detail",
  "android_latest",
  "one_ui",
  "ram",
  "storage",
  "display",
  "resolution",
  "battery",
  "sources",
  "codename",
  "firmware",
  "verification_notes",
];

const optionalFilled = (device) => OPTIONAL_SCORE_FIELDS.filter((field) => !isMissing(device[field])).length;

const top = [...after]
  .sort(
    (a, b) =>
      (b.data_quality?.completeness || 0) - (a.data_quality?.completeness || 0) ||
      optionalFilled(b) - optionalFilled(a) ||
      a.title.localeCompare(b.title)
  )
  .slice(0, 20)
  .map((device, index) => ({
    rank: index + 1,
    slug: device.slug,
    title: device.title,
    brand: device.brand,
    completeness: device.data_quality?.completeness ?? 0,
    optional_filled: optionalFilled(device),
    confidence: device.data_quality?.confidence || "low",
    enrichment_match: device.data_quality?.enrichment_match ?? null,
    missing_fields: device.data_quality?.missing_fields || [],
  }));

const gaps = Object.entries(
  after.reduce((acc, device) => {
    for (const field of ["released", "android", "kernel", "soc", "model_numbers", "ram", "storage", "display", "battery", "codename", "last_verified", "verified_by"]) {
      if (isMissing(device[field])) acc[field] = (acc[field] || 0) + 1;
    }
    return acc;
  }, {})
).sort((a, b) => b[1] - a[1]);

const enriched = after.filter((device) => Boolean(device.enrichment));
const byBrand = enriched.reduce((acc, device) => {
  acc[device.brand] = (acc[device.brand] || 0) + 1;
  return acc;
}, {});

const result = {
  generated_at: new Date().toISOString(),
  inputs: { before: BEFORE, after: AFTER },
  devices: { before: before.length, after: after.length },
  completeness: { before: completeness(before), after: completeness(after) },
  confidence: after.reduce((acc, device) => {
    const key = device.data_quality?.confidence || "low";
    acc[key] = (acc[key] || 0) + 1;
    return acc;
  }, {}),
  fields,
  quality: {
    android_valid: { before: androidBefore, after: androidAfter },
    battery_valid: { before: batteryBefore, after: batteryAfter },
  },
  enrichment: {
    devices_with_payload: enriched.length,
    coverage_rate: Number((enriched.length / after.length).toFixed(4)),
    mean_match_score: enriched.length
      ? Number((enriched.reduce((sum, device) => sum + Number(device.enrichment_match || 0), 0) / enriched.length).toFixed(3))
      : 0,
    by_brand: Object.fromEntries(Object.entries(byBrand).sort((a, b) => b[1] - a[1])),
  },
  top_by_completeness: top,
  remaining_gaps: Object.fromEntries(gaps),
};

const json = JSON.stringify(result, null, 2) + "\n";
if (OUT) {
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, json);
  console.error(`wrote ${OUT}`);
}
console.log(json);
