#!/usr/bin/env node
/**
 * merge-devices.mjs — canonicalize, deduplicate, and enrich the device wiki.
 *
 * Design goals
 * ------------
 * 1. Deduplicate by normalized model number first, then by canonical title.
 *    Model numbers are read from `model_numbers`, the title (e.g. "SM-F956B"),
 *    and the enrichment payload (`enrichment.models`).
 * 2. Never overwrite a verified value. Values from records with a verifier or
 *    a `last_verified` date outrank unverified index values, which outrank
 *    scraped GSMArena values.
 * 3. Fill only missing fields. Disagreements are preserved in `conflicts[]`
 *    instead of being silently resolved.
 * 4. Add `data_quality` to every device: completeness, missing fields,
 *    confidence, issue codes, and rejected enrichment fields.
 * 5. Emit a machine-readable report and a redirect map for slug migration.
 *
 * Usage (defaults are relative to this script, so no args are required):
 *   node tools/merge-devices.mjs \
 *     --index ../../devices-index.json \
 *     --enrichment ../../devices-enriched.json \
 *     --out ../../devices-merged.json \
 *     --report ../../devices-merged-report.json \
 *     --redirects ../../devices-merged-redirects.json
 *
 * Optional:
 *   --min-match 0.55    Reject enrichment below this title-match score.
 *   --no-enrichment     Baseline run: dedupe/merge only, ignore the payloads.
 *
 * This script is deliberately dependency-free (Node 18+).
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "../..");

const args = parseArgs(process.argv.slice(2));
const INDEX_PATH = path.resolve(args.index || path.join(REPO_ROOT, "devices-index.json"));
const ENRICHMENT_PATH = path.resolve(args.enrichment || path.join(REPO_ROOT, "devices-enriched.json"));
const OUT_PATH = path.resolve(args.out || path.join(REPO_ROOT, "devices-merged.json"));
const REPORT_PATH = path.resolve(args.report || path.join(REPO_ROOT, "devices-merged-report.json"));
const REDIRECTS_PATH = path.resolve(args.redirects || path.join(REPO_ROOT, "devices-merged-redirects.json"));
const MIN_MATCH = Number(args["min-match"] || 0.55);
const NO_ENRICHMENT = args["no-enrichment"] === "true" || args["no-enrichment"] === true;
const NOW = new Date().toISOString();

/* ------------------------------------------------------------------ */
/* CLI / IO                                                            */
/* ------------------------------------------------------------------ */

function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (!arg.startsWith("--")) continue;
    const eq = arg.indexOf("=");
    if (eq !== -1) {
      out[arg.slice(2, eq)] = arg.slice(eq + 1);
      continue;
    }
    const key = arg.slice(2);
    const next = argv[i + 1];
    if (next && !next.startsWith("--")) {
      out[key] = next;
      i++;
    } else {
      out[key] = "true";
    }
  }
  return out;
}

function readJson(file) {
  if (!fs.existsSync(file)) throw new Error("Input not found: " + file);
  const raw = fs.readFileSync(file, "utf8");
  try {
    return JSON.parse(raw);
  } catch (err) {
    throw new Error("Invalid JSON in " + file + ": " + err.message);
  }
}

function toArray(data) {
  if (Array.isArray(data)) return data;
  if (data && Array.isArray(data.devices)) return data.devices;
  if (data && Array.isArray(data.items)) return data.items;
  throw new Error("Expected a JSON array, or an object with a devices/items array");
}

function writeJson(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(value, null, 2) + "\n", "utf8");
}

/* ------------------------------------------------------------------ */
/* Text / value helpers                                                */
/* ------------------------------------------------------------------ */

const MISSING_VALUES = new Set(["", "—", "–", "-", "n/a", "na", "unknown", "tbd", "null", "undefined"]);

function text(value) {
  if (value === undefined || value === null) return "";
  return String(value).replace(/\s+/g, " ").trim();
}

function lower(value) {
  return text(value).toLowerCase();
}

function isMissing(value) {
  if (value === undefined || value === null) return true;
  if (Array.isArray(value)) return value.filter((v) => !isMissing(v)).length === 0;
  if (typeof value === "string") return MISSING_VALUES.has(value.trim().toLowerCase());
  return false;
}

function arrayify(value) {
  if (Array.isArray(value)) return value.map(text).filter((v) => v && !isMissing(v));
  if (isMissing(value)) return [];
  return text(value)
    .split(/[,;|]/)
    .map(text)
    .filter((v) => v && !isMissing(v));
}

function uniqueBy(values, keyFn) {
  const seen = new Set();
  const out = [];
  for (const value of values) {
    const key = keyFn(value);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(value);
  }
  return out;
}

function uniqueSorted(values) {
  return uniqueBy(arrayify(values), lower).sort((a, b) => a.localeCompare(b));
}

function slugify(value) {
  return text(value)
    .toLowerCase()
    .replace(/\+/g, " plus ")
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

const BRAND_DISPLAY = {
  asus: "Asus",
  google: "Google",
  honor: "Honor",
  huawei: "Huawei",
  meizu: "Meizu",
  motorola: "Motorola",
  nokia: "Nokia",
  nothing: "Nothing",
  oneplus: "OnePlus",
  oppo: "Oppo",
  realme: "Realme",
  samsung: "Samsung",
  sony: "Sony",
  tecno: "Tecno",
  vivo: "Vivo",
  xiaomi: "Xiaomi",
};

function brandDisplay(brand) {
  return BRAND_DISPLAY[lower(brand)] || text(brand);
}

/**
 * Remove only variant qualifiers from a title, not meaningful parentheticals
 * such as a model year. "(SM-F956B, bit 2)" is a variant; "(2026)" is a name.
 */
function stripVariantQualifier(title) {
  return text(title)
    .replace(/\s*\(([^)]*)\)/g, (match, inner) => {
      const value = text(inner);
      if (/\b(?:SM|XT|model|bit|firmware|variant|build)\b/i.test(value)) return "";
      if (/^[A-Z]{1,4}[- ]?[A-Z0-9]{3,}(?:[/,][A-Z0-9-]+)*$/i.test(value)) return "";
      return match;
    })
    .replace(/\s+/g, " ")
    .trim();
}

function cleanTitle(title, brand) {
  let value = text(title);
  const brandText = text(brand);
  if (brandText && value.toLowerCase().startsWith(brandText.toLowerCase() + " ")) {
    value = brandDisplay(brandText) + value.slice(brandText.length);
  }
  return value;
}

function titleCore(title, brand) {
  let value = stripVariantQualifier(title)
    .toLowerCase()
    .replace(/\+/g, " plus ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
  const brandText = text(brand)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
  if (brandText && value.startsWith(brandText + " ")) value = value.slice(brandText.length + 1);
  return value;
}

function titleKey(device) {
  return lower(device.brand) + "|" + titleCore(device.title, device.brand);
}

function canonicalSlugFor(title, brand) {
  const brandSlug = slugify(brand);
  let core = text(title);
  const brandText = text(brand);
  if (brandText && core.toLowerCase().startsWith(brandText.toLowerCase() + " ")) {
    core = core.slice(brandText.length + 1);
  }
  return brandSlug + "--" + slugify(core);
}

function tokenJaccard(a, b) {
  const left = new Set(text(a).split(" ").filter(Boolean));
  const right = new Set(text(b).split(" ").filter(Boolean));
  if (!left.size || !right.size) return 0;
  let intersection = 0;
  for (const token of left) if (right.has(token)) intersection++;
  return intersection / (left.size + right.size - intersection);
}

/* ------------------------------------------------------------------ */
/* Model numbers                                                       */
/* ------------------------------------------------------------------ */

const MODEL_TOKEN_RE =
  /\b(SM-[A-Z0-9]{4,}[A-Z0-9/]*|XT\d{4,}[A-Z0-9-]*|[A-Z]{1,3}\d{3,}[A-Z0-9-]*)\b/gi;

function modelKeysFromText(value) {
  const keys = new Set();
  for (const match of text(value).matchAll(MODEL_TOKEN_RE)) {
    const raw = match[1].toUpperCase();
    const exact = raw.replace(/[^A-Z0-9]/g, "");
    if (exact.length < 4) continue;
    keys.add(exact);
    const samsung = raw.match(/^SM-?([A-Z]\d{3})/);
    if (samsung) keys.add("SM" + samsung[1]);
    const motorola = raw.match(/^XT(\d{4})/);
    if (motorola) keys.add("XT" + motorola[1]);
    const pixel = exact.match(/^(G[A-Z0-9]{4})/);
    if (pixel) keys.add(pixel[1]);
  }
  return [...keys];
}

function modelKeysFromList(value) {
  const keys = new Set();
  const items = Array.isArray(value) ? value : text(value).split(/[,;|]/);
  for (const item of items) {
    for (const key of modelKeysFromText(item)) keys.add(key);
  }
  return [...keys];
}

function modelNumbersFromText(value) {
  const out = [];
  for (const match of text(value).matchAll(MODEL_TOKEN_RE)) out.push(match[1].toUpperCase());
  return out;
}

function deviceModelKeys(device) {
  const keys = new Set();
  for (const key of modelKeysFromList(device.model_numbers)) keys.add(key);
  for (const key of modelKeysFromText(device.title)) keys.add(key);
  for (const key of modelKeysFromList(device.enrichment && device.enrichment.models)) keys.add(key);
  return [...keys];
}

function findSharedModelKey(records) {
  const counts = new Map();
  for (const record of records) {
    for (const key of deviceModelKeys(record)) counts.set(key, (counts.get(key) || 0) + 1);
  }
  const shared = [...counts.entries()]
    .filter(([, count]) => count >= 2)
    .sort((a, b) => b[1] - a[1]);
  return shared.length ? shared[0][0] : "";
}

function titlesCompatible(a, b) {
  if (lower(a.brand) !== lower(b.brand)) return false;
  const left = titleCore(a.title, a.brand);
  const right = titleCore(b.title, b.brand);
  if (!left || !right) return false;
  if (left === right) return true;
  return tokenJaccard(left, right) >= 0.75;
}

/* ------------------------------------------------------------------ */
/* Field semantics                                                     */
/* ------------------------------------------------------------------ */

const MONTHS = {
  january: "01",
  february: "02",
  march: "03",
  april: "04",
  may: "05",
  june: "06",
  july: "07",
  august: "08",
  september: "09",
  october: "10",
  november: "11",
  december: "12",
};

function androidMajor(value) {
  const match = text(value).match(/(\d{1,2})(?:\.\d+)?/);
  return match ? Number(match[1]) : null;
}

function yearOf(value) {
  const match = text(value).match(/\b(19|20)\d{2}\b/);
  return match ? Number(match[0]) : null;
}

function kernelMajorMinor(value) {
  const match = text(value).match(/\b(\d+)\.(\d+)/);
  return match ? match[1] + "." + match[2] : "";
}

function isoReleased(value) {
  const source = text(value);
  // ISO input first: enrichment carries `released_iso` ("2025-02-28").
  const iso = source.match(/\b((?:19|20)\d{2})-(\d{2})(?:-(\d{2}))?\b/);
  if (iso) return iso[1] + "-" + iso[2] + (iso[3] ? "-" + iso[3] : "");
  const match = source.match(/(19|20)\d{2}(?:,\s*([A-Za-z]+)(?:\s+(\d{1,2}))?)?/);
  if (!match) return "";
  const year = match[0].slice(0, 4);
  const month = match[2] ? MONTHS[match[2].toLowerCase()] : "";
  if (!month) return year;
  const day = match[3] ? String(match[3]).padStart(2, "0") : "";
  return year + "-" + month + (day ? "-" + day : "");
}

/**
 * "16 (One UI 8.5)" -> {android:"16", one_ui:"8.5"}.
 * The wiki schema stores the bare Android version; the skin belongs in one_ui.
 */
function splitAndroidSkin(value) {
  const source = text(value);
  if (!source || source === "—") return null;
  if (/^\d{1,2}(?:\.\d+)?$/.test(source)) return null;
  const major = source.match(/^Android\s*(\d{1,2}(?:\.\d+)?)/i) || source.match(/^(\d{1,2}(?:\.\d+)?)\b/);
  if (!major) return null;
  const version = major[1];
  if (!validAndroid(version)) return null;
  const skin = source.match(/\(\s*([A-Za-z][^)]*?)\s*\)/);
  return { android: version, one_ui: skin ? text(skin[1]).replace(/^One UI\s*/i, "") : "" };
}

function validAndroid(value) {
  const source = text(value);
  if (!/^\d{1,2}(?:\.\d+)?$/.test(source)) return false;
  const major = Number(source);
  return major >= 7 && major <= 20;
}

function validSoc(value) {
  const source = text(value);
  if (isMissing(source) || source.length > 90) return false;
  return !/\b(mAh|AMOLED|OLED|LCD|Hz|nits|inches|GB RAM|storage|display)\b/i.test(source);
}

function validBattery(value) {
  const source = text(value);
  if (!/\d[\d,]*\s*mAh/i.test(source)) return false;
  if (/\b(AMOLED|OLED|LCD|Hz|nits|inches)\b/i.test(source)) return false;
  return source.length <= 70;
}

function cleanDisplay(value) {
  const match = text(value).match(/(\d+(?:\.\d+)?)\s*(?:inches|inch|"|″|”)/i);
  return match ? match[1] + '"' : "";
}

function ramOptions(internal) {
  const out = new Set();
  for (const match of text(internal).matchAll(/(\d+)\s*GB\s*RAM/gi)) out.add(match[1] + " GB");
  return [...out];
}

function storageOptions(internal) {
  const out = new Set();
  for (const match of text(internal).matchAll(/(\d+(?:\.\d+)?)\s*(GB|TB)\s+(?=\d+\s*GB\s*RAM)/gi)) {
    out.add(match[1] + " " + match[2].toUpperCase());
  }
  return [...out];
}

function normalizeSoc(value) {
  return lower(value)
    .replace(/\([^)]*\)/g, " ")
    .replace(/\b(qualcomm|mediatek|samsung|google|apple|snapdragon|exynos|tensor|dimensity|helio)\b/g, " ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function valueKey(field, value) {
  switch (field) {
    case "android":
      return String(androidMajor(value));
    case "released":
      return String(yearOf(value));
    case "kernel":
      return kernelMajorMinor(value) || lower(value);
    case "soc":
      return normalizeSoc(value);
    case "model_numbers":
      return arrayify(value).map(lower).sort().join("|");
    default:
      return lower(value).replace(/[^a-z0-9]+/g, " ").trim();
  }
}

function bootloaderPolarity(value) {
  const source = lower(value);
  if (/varies/.test(source)) return "varies";
  if (/\b(not unlockable|locked|no official unlock|closed|removed)\b/.test(source) && !/\bunlockable\b/.test(source)) {
    return "locked";
  }
  if (/\b(unlockable|unlock)\b/.test(source)) return "unlockable";
  return "other";
}

function statusPolarity(value) {
  const source = lower(value);
  if (/\b(not rooted|no public method|no known method|unrooted)\b/.test(source)) return "not_rooted";
  if (/\b(rooted|rootable|magisk|kernelsu|apatch|temp root)\b/.test(source)) return "rooted";
  return "other";
}

function severityFor(field, values) {
  if (field === "android") {
    const majors = new Set(values.map(androidMajor).filter((n) => n !== null));
    return majors.size > 1 ? "high" : "low";
  }
  if (field === "released") {
    const years = new Set(values.map(yearOf).filter((n) => n !== null));
    return years.size > 1 ? "high" : "low";
  }
  if (field === "kernel") {
    const kernels = new Set(values.map(kernelMajorMinor).filter(Boolean));
    return kernels.size > 1 ? "medium" : "low";
  }
  if (field === "soc") {
    const norms = values.map(normalizeSoc);
    const compatible = norms.every((a) => norms.some((b) => a === b || a.includes(b) || b.includes(a)));
    return compatible ? "low" : "medium";
  }
  if (field === "bootloader") {
    const polarities = new Set(values.map(bootloaderPolarity));
    if (polarities.has("locked") && polarities.has("unlockable")) return "high";
    return "medium";
  }
  if (field === "status") {
    const polarities = new Set(values.map(statusPolarity));
    if (polarities.has("not_rooted") && polarities.has("rooted")) return "high";
    const source = values.map(lower);
    if (source.some((v) => /temp|per-boot/.test(v)) && source.some((v) => /persistent/.test(v))) return "high";
    return "medium";
  }
  if (field === "brand" || field === "title") return "high";
  return "medium";
}

function conflictFor(field, candidates, chosen, conflictType) {
  if (!candidates.length || !chosen) return null;
  const uniqueValues = uniqueBy(candidates, (candidate) => lower(candidate.value));
  if (uniqueValues.length <= 1) return null;
  const keys = new Set(uniqueValues.map((candidate) => valueKey(field, candidate.value)));
  const formatOnly = keys.size === 1;
  return {
    field,
    severity: formatOnly ? "low" : severityFor(field, uniqueValues.map((candidate) => candidate.value)),
    conflict_type: conflictType || "duplicate",
    reason: formatOnly ? "format differs but the underlying value matches" : "duplicate records disagree",
    kept: chosen.value,
    kept_source: chosen.source,
    values: uniqueValues.map((candidate) => ({
      value: candidate.value,
      source: candidate.source,
      slug: candidate.slug,
      verified: candidate.verified,
    })),
  };
}

/* ------------------------------------------------------------------ */
/* Verification / completeness                                         */
/* ------------------------------------------------------------------ */

const REQUIRED_FIELDS = [
  "released",
  "android",
  "kernel",
  "soc",
  "bootloader",
  "status",
  "model_numbers",
  "last_verified",
  "verified_by",
];

const OPTIONAL_FIELDS = [
  "codename",
  "ram",
  "storage",
  "display",
  "battery",
  "sources",
  "firmware",
  "verification_notes",
  "one_ui",
  "released_detail",
  "resolution",
  "ram_options",
  "storage_options",
];

function isVerified(device) {
  return Boolean(device && (device.verified === true || !isMissing(device.verified_by) || !isMissing(device.last_verified)));
}

function completenessOf(device) {
  const filled = REQUIRED_FIELDS.filter((field) => !isMissing(device[field])).length;
  return Math.round((filled / REQUIRED_FIELDS.length) * 100);
}

function countFilled(device) {
  return Object.values(device).filter((value) => !isMissing(value)).length;
}

/* ------------------------------------------------------------------ */
/* Dedupe (union-find)                                                 */
/* ------------------------------------------------------------------ */

function createDSU() {
  const parent = new Map();
  const find = (value) => {
    if (!parent.has(value)) parent.set(value, value);
    let root = parent.get(value);
    if (root !== value) {
      root = find(root);
      parent.set(value, root);
    }
    return root;
  };
  const union = (a, b) => {
    const rootA = find(a);
    const rootB = find(b);
    if (rootA !== rootB) parent.set(rootB, rootA);
  };
  return { find, union };
}

function groupDevices(devices) {
  const dsu = createDSU();
  const suspects = [];

  devices.forEach((device, index) => {
    dsu.union("t:" + titleKey(device), "d:" + index);
  });

  const buckets = new Map();
  devices.forEach((device, index) => {
    for (const key of deviceModelKeys(device)) {
      if (!buckets.has(key)) buckets.set(key, []);
      buckets.get(key).push(index);
    }
  });

  for (const [key, indexes] of buckets) {
    if (indexes.length < 2) continue;
    for (let i = 0; i < indexes.length; i++) {
      for (let j = i + 1; j < indexes.length; j++) {
        const left = devices[indexes[i]];
        const right = devices[indexes[j]];
        if (titlesCompatible(left, right)) {
          dsu.union("m:" + key, "d:" + indexes[i]);
          dsu.union("m:" + key, "d:" + indexes[j]);
        } else {
          suspects.push({
            model_key: key,
            a: left.slug,
            b: right.slug,
            a_title: left.title,
            b_title: right.title,
            reason: "shared model key but incompatible titles",
          });
        }
      }
    }
  }

  const groups = new Map();
  devices.forEach((device, index) => {
    const root = dsu.find("d:" + index);
    if (!groups.has(root)) groups.set(root, []);
    groups.get(root).push({ device, index });
  });

  return { groups: [...groups.values()], suspects };
}

/* ------------------------------------------------------------------ */
/* Merge                                                               */
/* ------------------------------------------------------------------ */

function candidateList(records, field) {
  return records
    .filter((record) => !isMissing(record[field]))
    .map((record) => ({
      value: record[field],
      slug: record.slug,
      source: isVerified(record) ? "verified:" + record.slug : "index:" + record.slug,
      verified: isVerified(record),
    }));
}

function chooseCandidate(field, candidates, survivor) {
  if (!candidates.length) return null;

  if (field === "last_verified") {
    return [...candidates].sort((a, b) => text(a.value).localeCompare(text(b.value))).slice(-1)[0];
  }

  if (field === "fresh") {
    const ok = candidates.find((candidate) => lower(candidate.value) === "ok");
    if (ok) return ok;
    return candidates.find((candidate) => candidate.slug === survivor.slug) || candidates[0];
  }

  const verified = candidates.filter((candidate) => candidate.verified);
  if (verified.length) {
    const verifiedSurvivor = verified.find((candidate) => candidate.slug === survivor.slug);
    return verifiedSurvivor || verified[0];
  }

  // The canonical record's value wins over a majority of duplicate variants.
  // Duplicates often represent different firmware states, not a typo vote.
  const survivorCandidate = candidates.find((candidate) => candidate.slug === survivor.slug);
  if (survivorCandidate) {
    if (field === "android" || field === "soc") {
      const sameValue = candidates.filter(
        (candidate) => valueKey(field, candidate.value) === valueKey(field, survivorCandidate.value)
      );
      const richer = [...sameValue].sort((a, b) => text(b.value).length - text(a.value).length)[0];
      if (richer && text(richer.value).length > text(survivorCandidate.value).length) return richer;
    }
    return survivorCandidate;
  }

  const groups = new Map();
  for (const candidate of candidates) {
    const key = valueKey(field, candidate.value);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(candidate);
  }

  const ranked = [...groups.values()].sort((a, b) => b.length - a.length);
  return ranked[0][0];
}

function pickCanonicalTitle(records, survivor) {
  const candidates = records.map((record) => cleanTitle(stripVariantQualifier(record.title), record.brand));
  const plain = candidates.filter((title) => !/\(/.test(title));
  const pool = plain.length ? plain : candidates;
  const survivorTitle = cleanTitle(stripVariantQualifier(survivor.title), survivor.brand);
  if (pool.includes(survivorTitle)) return survivorTitle;
  const counts = new Map();
  for (const title of pool) counts.set(title, (counts.get(title) || 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].length - b[0].length)[0][0];
}

function survivorRank(entry) {
  const device = entry.device;
  const clean = stripVariantQualifier(device.title) === text(device.title) ? 1 : 0;
  const canonical =
    canonicalSlugFor(cleanTitle(stripVariantQualifier(device.title), device.brand), device.brand) === device.slug ? 1 : 0;
  return {
    score: (isVerified(device) ? 1000 : 0) + completenessOf(device) * 10 + countFilled(device),
    canonical,
    clean,
    slugLength: device.slug.length,
    index: entry.index,
  };
}

function mergeGroup(entries) {
  const sorted = [...entries].sort((a, b) => {
    const left = survivorRank(a);
    const right = survivorRank(b);
    return (
      right.score - left.score ||
      right.canonical - left.canonical ||
      right.clean - left.clean ||
      left.slugLength - right.slugLength ||
      left.index - right.index
    );
  });

  const survivor = sorted[0].device;
  const records = entries.map((entry) => entry.device);
  const title = pickCanonicalTitle(records, survivor);
  const merged = {
    slug: survivor.slug,
    canonical_slug: canonicalSlugFor(title, survivor.brand),
    title,
    brand: survivor.brand,
    model_numbers: uniqueSorted([
      ...records.flatMap((record) => arrayify(record.model_numbers)),
      ...records.flatMap((record) => modelNumbersFromText(record.title)),
    ]),
  };

  const conflicts = [];
  const fieldSources = {};

  const brandCandidates = candidateList(records, "brand");
  const brandConflict = conflictFor("brand", brandCandidates, {
    value: survivor.brand,
    slug: survivor.slug,
    source: "index:" + survivor.slug,
    verified: isVerified(survivor),
  });
  if (brandConflict) conflicts.push(brandConflict);
  fieldSources.brand = "index:" + survivor.slug;

  const mergeFields = [
    "android",
    "android_latest",
    "os",
    "kernel",
    "soc",
    "bootloader",
    "status",
    "released",
    "released_detail",
    "one_ui",
    "codename",
    "ram",
    "storage",
    "display",
    "display_type",
    "resolution",
    "battery",
    "unlock_method",
    "verification_notes",
    "verified_by",
    "fresh",
  ];

  for (const field of mergeFields) {
    const candidates = candidateList(records, field);
    const chosen = chooseCandidate(field, candidates, survivor);
    if (!chosen) continue;
    merged[field] = chosen.value;
    fieldSources[field] = chosen.source;
    const conflict = conflictFor(field, candidates, chosen);
    if (conflict) conflicts.push(conflict);
  }

  const lastVerified = candidateList(records, "last_verified");
  if (lastVerified.length) {
    const chosen = chooseCandidate("last_verified", lastVerified, survivor);
    merged.last_verified = chosen.value;
    fieldSources.last_verified = chosen.source;
  } else {
    merged.last_verified = "";
  }

  for (const field of ["firmware", "known_issues", "root_methods", "sources", "ram_options", "storage_options"]) {
    const values = [];
    for (const record of records) {
      for (const value of arrayify(record[field])) {
        if (!values.some((existing) => lower(existing) === lower(value))) values.push(value);
      }
    }
    merged[field] = values;
    if (values.length) fieldSources[field] = "union";
  }

  merged.merged_from = uniqueBy(
    records.map((record) => record.slug),
    lower
  );
  merged.legacy_slugs = merged.merged_from.filter((slug) => slug !== survivor.slug);
  merged.title_variants = uniqueBy(
    records.map((record) => text(record.title)),
    lower
  );
  merged.conflicts = conflicts;
  merged.field_sources = fieldSources;

  const sharedModel = findSharedModelKey(records);
  merged.canonical_key = sharedModel
    ? "model:" + sharedModel
    : "title:" + titleKey({ brand: survivor.brand, title });
  merged.merge_reason = sharedModel ? "model_number" : "title";
  merged.__order = Math.min(...entries.map((entry) => entry.index));

  return merged;
}

/* ------------------------------------------------------------------ */
/* Enrichment                                                          */
/* ------------------------------------------------------------------ */

function normalizeEnrichmentInput(records) {
  return records.map((record, index) => {
    const enrichment =
      record.enrichment && typeof record.enrichment === "object"
        ? record.enrichment
        : record.gsmarena_url
          ? record
          : null;
    return {
      slug: text(record.slug),
      title: text(record.title || (enrichment && enrichment.gsmarena_title) || ""),
      brand: text(record.brand),
      status: text(record.enrichment_status),
      enrichment,
      match_score: Number((enrichment && enrichment.match_score) ?? record.match_score),
      index,
    };
  });
}

function buildEnrichmentIndex(records) {
  const bySlug = new Map();
  const byTitle = new Map();
  const byModel = new Map();
  for (const record of records) {
    if (!record.enrichment) continue;
    if (record.slug) bySlug.set(record.slug, record);
    if (record.title) byTitle.set(titleKey({ brand: record.brand, title: record.title }), record);
    for (const key of modelKeysFromList(record.enrichment.models)) {
      if (!byModel.has(key)) byModel.set(key, []);
      byModel.get(key).push(record);
    }
  }
  return { bySlug, byTitle, byModel };
}

function enrichmentScore(device, record) {
  if (Number.isFinite(record.match_score)) return record.match_score;
  if (record.slug && (device.merged_from || []).includes(record.slug)) return 1;
  const left = titleCore(device.title, device.brand);
  const right = titleCore((record.enrichment && record.enrichment.gsmarena_title) || record.title, device.brand);
  return tokenJaccard(left, right);
}

function findEnrichmentRecord(device, index) {
  const candidates = [];
  for (const slug of device.merged_from || []) {
    const record = index.bySlug.get(slug);
    if (record) candidates.push(record);
  }
  const byTitle = index.byTitle.get(titleKey(device));
  if (byTitle) candidates.push(byTitle);
  for (const key of deviceModelKeys(device)) {
    for (const record of index.byModel.get(key) || []) candidates.push(record);
  }

  // Never enrich a device from a different brand's page, even when the title
  // similarity is high (sub-brands often share model names).
  const sameBrand = candidates.filter(
    (record) => !record.brand || lower(record.brand) === lower(device.brand)
  );
  const unique = uniqueBy(sameBrand, (record) => record.slug + "|" + ((record.enrichment && record.enrichment.gsmarena_url) || ""));
  if (!unique.length) return null;
  unique.sort((a, b) => enrichmentScore(device, b) - enrichmentScore(device, a));
  return unique[0];
}

function addEnrichmentConflict(device, field, incoming, validate, severityOverride) {
  const current = device[field];
  if (isMissing(current) || isMissing(incoming)) return;
  if (!validate(incoming)) return;
  if (valueKey(field, current) === valueKey(field, incoming)) return;
  device.conflicts.push({
    field,
    severity: severityOverride || severityFor(field, [current, incoming]),
    conflict_type: "enrichment",
    reason: severityOverride === "low" ? "enrichment differs within the accepted year tolerance" : "enrichment disagrees with index",
    kept: current,
    kept_source: device.field_sources[field] || "index",
    values: [
      {
        value: current,
        source: device.field_sources[field] || "index",
        slug: device.slug,
        verified: isVerified(device),
      },
      { value: incoming, source: "gsmarena", slug: device.slug, verified: false },
    ],
  });
}

function applyEnrichment(device, index, usedRecords, report) {
  const record = findEnrichmentRecord(device, index);
  if (!record || !record.enrichment) return;

  const score = enrichmentScore(device, record);
  if (score < MIN_MATCH) {
    report.rejected_enrichments.push({
      slug: device.slug,
      title: device.title,
      url: record.enrichment.gsmarena_url || "",
      score: Number(score.toFixed(3)),
      reason: "match score below threshold",
    });
    return;
  }

  usedRecords.add(record);
  const enrichment = record.enrichment;
  device.enrichment = { ...enrichment, match_score: Number(score.toFixed(3)) };
  device.enrichment_match = Number(score.toFixed(3));
  device.field_sources = device.field_sources || {};
  device.conflicts = device.conflicts || [];
  const rejected = [];

  addEnrichmentConflict(device, "soc", enrichment.soc, validSoc);
  addEnrichmentConflict(device, "released", enrichment.released, (value) => Boolean(isoReleased(value)), (() => {
    const wikiYear = yearOf(device.released);
    const pageYear = yearOf(enrichment.released_iso || enrichment.released);
    return wikiYear && pageYear && Math.abs(wikiYear - pageYear) <= 1 ? "low" : undefined;
  })());
  addEnrichmentConflict(device, "battery", enrichment.battery, validBattery);
  addEnrichmentConflict(device, "display", enrichment.display, (value) => Boolean(cleanDisplay(value)));

  if (isMissing(device.soc) && !isMissing(enrichment.soc)) {
    if (validSoc(enrichment.soc)) {
      device.soc = text(enrichment.soc);
      device.field_sources.soc = "gsmarena";
    } else {
      rejected.push({ field: "soc", value: text(enrichment.soc).slice(0, 120), reason: "not a SoC string" });
    }
  }

  /* Android -----------------------------------------------------------
   * `enrichment.android` is the LAUNCH version from the Platform/OS cell;
   * `enrichment.android_latest` is the "upgradable to" version. The index
   * value is often the CURRENT version, so a newer index value is recorded
   * as `android_latest` rather than reported as a conflict.
   */
  const launch = validAndroid(enrichment.android) ? text(enrichment.android) : "";
  const latest = validAndroid(enrichment.android_latest) ? text(enrichment.android_latest) : "";
  const current = text(device.android);
  const currentValid = validAndroid(current);
  const verifiedRecord = isVerified(device);

  if (isMissing(current) || current === "—") {
    if (launch) {
      device.android = launch;
      device.field_sources.android = "gsmarena";
      if (latest) {
        device.android_latest = latest;
        device.field_sources.android_latest = "gsmarena";
      }
    }
  } else if (!currentValid) {
    // Repair an unusable value ("Android", "63986220", "4") only when the
    // record is not verified. Verified values are never touched.
    if (verifiedRecord) {
      rejected.push({ field: "android", value: current.slice(0, 60), reason: "invalid value kept: record is verified" });
    } else if (launch) {
      device.conflicts.push({
        field: "android",
        severity: "high",
        conflict_type: "invalid_value_repaired",
        reason: "index value was not a usable Android version; replaced with the GSMArena launch version",
        kept: launch,
        kept_source: "gsmarena",
        values: [
          { value: current, source: device.field_sources.android || "index", slug: device.slug, verified: false },
          { value: launch, source: "gsmarena", slug: device.slug, verified: false },
        ],
      });
      device.android = launch;
      device.field_sources.android = "gsmarena";
      device.repaired_fields = [...(device.repaired_fields || []), "android"];
      if (latest) {
        device.android_latest = latest;
        device.field_sources.android_latest = "gsmarena";
      }
    } else if (enrichment.os_family && enrichment.os_family !== "Android") {
      // HarmonyOS/EMUI device: the device has no Android version at all, so
      // clearing the corrupt value is the accurate fix (never invent one).
      device.conflicts.push({
        field: "android",
        severity: "high",
        conflict_type: "invalid_value_cleared",
        reason: `index value was not a usable Android version and GSMArena reports ${enrichment.os_family}`,
        kept: "",
        kept_source: "gsmarena",
        values: [
          { value: current, source: device.field_sources.android || "index", slug: device.slug, verified: false },
          { value: text(enrichment.os), source: "gsmarena", slug: device.slug, verified: false },
        ],
      });
      device.android = "";
      device.field_sources.android = "gsmarena";
      device.repaired_fields = [...(device.repaired_fields || []), "android"];
      if (!isMissing(enrichment.os) && isMissing(device.os)) {
        device.os = text(enrichment.os);
        device.field_sources.os = "gsmarena";
      }
    }
  } else if (launch) {
    const currentMajor = androidMajor(current);
    const launchMajor = androidMajor(launch);
    if (currentMajor !== null && launchMajor !== null && currentMajor > launchMajor) {
      if (isMissing(device.android_latest)) {
        device.android_latest = current;
        device.field_sources.android_latest = "index";
      }
    } else if (currentMajor !== null && launchMajor !== null && currentMajor < launchMajor) {
      addEnrichmentConflict(device, "android", launch, validAndroid);
    } else if (latest && isMissing(device.android_latest)) {
      device.android_latest = latest;
      device.field_sources.android_latest = "gsmarena";
    }
  }

  if (!isMissing(enrichment.os) && !validAndroid(enrichment.os) && !device.os) {
    // Keep the full OS string when it is not a bare Android version.
    if (enrichment.os_family && enrichment.os_family !== "Android") {
      device.os = text(enrichment.os);
      device.field_sources.os = "gsmarena";
    }
  }

  if (isMissing(device.one_ui) && !isMissing(enrichment.one_ui)) {
    device.one_ui = text(enrichment.one_ui);
    device.field_sources.one_ui = "gsmarena";
  }

  if (isMissing(device.display) && !isMissing(enrichment.display)) {
    const display = cleanDisplay(enrichment.display);
    if (display) {
      device.display = display;
      device.field_sources.display = "gsmarena";
    } else {
      rejected.push({ field: "display", value: text(enrichment.display).slice(0, 120), reason: "could not extract inches" });
    }
  }

  if (isMissing(device.resolution) && !isMissing(enrichment.resolution)) {
    device.resolution = text(enrichment.resolution);
    device.field_sources.resolution = "gsmarena";
  }

  if (isMissing(device.battery) && !isMissing(enrichment.battery)) {
    if (validBattery(enrichment.battery)) {
      device.battery = text(enrichment.battery);
      device.field_sources.battery = "gsmarena";
    } else {
      rejected.push({
        field: "battery",
        value: text(enrichment.battery).slice(0, 120),
        reason: "battery cell contains display/panel text, not mAh",
      });
    }
  }

  if (!isMissing(enrichment.released)) {
    const iso = isoReleased(enrichment.released);
    if (iso) {
      if (isMissing(device.released)) {
        device.released = iso.slice(0, 4);
        device.field_sources.released = "gsmarena";
      }
      if (isMissing(device.released_detail)) {
        device.released_detail = iso;
        device.field_sources.released_detail = "gsmarena";
      }
    }
  }

  const models = arrayify(enrichment.models);
  if (models.length) {
    device.model_numbers = uniqueSorted([...arrayify(device.model_numbers), ...models]);
    device.field_sources.model_numbers = "gsmarena+index";
  }

  if (enrichment.gsmarena_url) {
    device.sources = uniqueSorted([...arrayify(device.sources), enrichment.gsmarena_url]);
    device.field_sources.sources = "gsmarena";
  }

  const ram = ramOptions(enrichment.internal);
  if (ram.length) {
    device.ram_options = uniqueSorted([...arrayify(device.ram_options), ...ram]);
    device.field_sources.ram_options = "gsmarena";
  }
  const storage = storageOptions(enrichment.internal);
  if (storage.length) {
    device.storage_options = uniqueSorted([...arrayify(device.storage_options), ...storage]);
    device.field_sources.storage_options = "gsmarena";
  }

  if (isMissing(device.ram) && ram.length === 1) {
    device.ram = ram[0];
    device.field_sources.ram = "gsmarena";
  } else if (isMissing(device.ram) && ram.length > 1) {
    rejected.push({ field: "ram", value: ram.join(", "), reason: "multiple RAM configurations; see ram_options" });
  }

  if (isMissing(device.storage) && storage.length === 1) {
    device.storage = storage[0];
    device.field_sources.storage = "gsmarena";
  } else if (isMissing(device.storage) && storage.length > 1) {
    rejected.push({ field: "storage", value: storage.join(", "), reason: "multiple storage configurations; see storage_options" });
  }

  device.enrichment_rejections = rejected;
}

/* ------------------------------------------------------------------ */
/* Data quality audit                                                  */
/* ------------------------------------------------------------------ */

const SUB_BRANDS = ["honor", "oneplus", "hmd", "poco", "redmi", "black shark"];

function brandMismatch(device) {
  const title = lower(device.title);
  const brand = lower(device.brand);
  for (const subBrand of SUB_BRANDS) {
    if (title.startsWith(brand + " " + subBrand + " ") || title === brand + " " + subBrand) {
      return {
        sub_brand: subBrand,
        severity: ["honor", "oneplus", "hmd"].includes(subBrand) ? "high" : "low",
      };
    }
  }
  return null;
}

function auditDevice(device) {
  const issues = [];

  const android = text(device.android);
  if (!isMissing(android)) {
    if (!/^\d{1,2}(?:\.\d+)?$/.test(android)) {
      const numericOnly = /^\d+$/.test(android);
      const major = numericOnly && android.length > 2 ? null : androidMajor(android);
      issues.push({
        code: major === null ? "android_invalid" : "android_format",
        severity: major === null ? "high" : "low",
        field: "android",
        value: android,
        message:
          major === null
            ? "Android value is not a version number"
            : "Android version has extra text; store the bare version and put the skin in one_ui",
      });
    } else {
      const major = Number(android);
      if (major < 7 || major > 20) {
        issues.push({
          code: "android_out_of_range",
          severity: "high",
          field: "android",
          value: android,
          message: "Android version is outside the plausible range for this device set",
        });
      } else if (major > 17) {
        issues.push({
          code: "android_future",
          severity: "medium",
          field: "android",
          value: android,
          message: "Android version is newer than the current known release; verify",
        });
      }
    }
  }

  const released = text(device.released);
  if (!isMissing(released)) {
    if (!/^(19|20)\d{2}(?:-(?:0[1-9]|1[0-2]))?$/.test(released)) {
      issues.push({
        code: "released_invalid",
        severity: "high",
        field: "released",
        value: released,
        message: "Released value must be YYYY or YYYY-MM",
      });
    } else if (/^\d{4}$/.test(released)) {
      issues.push({
        code: "released_year_only",
        severity: "low",
        field: "released",
        value: released,
        message: "Released value is year-only; schema v2 wants YYYY-MM",
      });
    }
  }

  const kernel = text(device.kernel);
  if (!isMissing(kernel) && /^\d+\.x$/i.test(kernel)) {
    issues.push({
      code: "kernel_vague",
      severity: "low",
      field: "kernel",
      value: kernel,
      message: "Kernel branch is too vague; record major.minor and firmware build",
    });
  }

  const soc = text(device.soc);
  if (!isMissing(soc) && /\b(mAh|AMOLED|OLED|LCD|Hz|nits|inches|GB RAM)\b/i.test(soc)) {
    issues.push({
      code: "soc_invalid",
      severity: "high",
      field: "soc",
      value: soc,
      message: "SoC field contains display/battery text",
    });
  }

  if (/\bseries\b/i.test(text(device.title))) {
    issues.push({
      code: "title_series",
      severity: "medium",
      field: "title",
      value: device.title,
      message: "Collection/series page modelled as a single device",
    });
  }

  if (/^[a-z]/.test(text(device.title))) {
    issues.push({
      code: "title_lowercase",
      severity: "low",
      field: "title",
      value: device.title,
      message: "Title starts with a lowercase letter",
    });
  }

  const mismatch = brandMismatch(device);
  if (mismatch) {
    issues.push({
      code: "brand_mismatch",
      severity: mismatch.severity,
      field: "brand",
      value: device.brand + " / " + device.title,
      message: "Title names '" + mismatch.sub_brand + "' but brand field is '" + device.brand + "'",
    });
  }

  if (device.canonical_slug && device.slug !== device.canonical_slug) {
    issues.push({
      code: "slug_legacy",
      severity: "low",
      field: "slug",
      value: device.slug,
      message: "Slug does not match the documented brand-once canonical slug",
    });
  }

  if (isVerified(device) && isMissing(device.verified_by)) {
    issues.push({
      code: "verification_incomplete",
      severity: "medium",
      field: "verified_by",
      value: device.last_verified || "",
      message: "Verified date exists without a named verifier and firmware build",
    });
  }

  if (!isVerified(device)) {
    issues.push({
      code: "unverified",
      severity: "low",
      field: "last_verified",
      value: "",
      message: "No named verifier or verification date",
    });
  }

  if (isMissing(device.model_numbers)) {
    issues.push({
      code: "missing_model_numbers",
      severity: "low",
      field: "model_numbers",
      value: "",
      message: "No model numbers recorded",
    });
  }

  for (const conflict of device.conflicts || []) {
    if (conflict.severity === "high") {
      issues.push({
        code: "conflict_high",
        severity: "high",
        field: conflict.field,
        value: conflict.values.map((value) => value.value).join(" | "),
        message: "High-severity conflict on " + conflict.field,
      });
    }
  }

  for (const rejection of device.enrichment_rejections || []) {
    issues.push({
      code: "enrichment_field_rejected",
      severity: "low",
      field: rejection.field,
      value: rejection.value,
      message: rejection.reason,
    });
  }

  return issues;
}

function computeDataQuality(device) {
  const missing = REQUIRED_FIELDS.filter((field) => isMissing(device[field]));
  const completeness = Math.round(((REQUIRED_FIELDS.length - missing.length) / REQUIRED_FIELDS.length) * 100);
  const verified = isVerified(device);
  const verificationComplete = Boolean(
    !isMissing(device.verified_by) &&
      !isMissing(device.last_verified) &&
      !isMissing(device.firmware) &&
      !isMissing(device.verification_notes)
  );
  const highConflicts = (device.conflicts || []).filter((conflict) => conflict.severity === "high").length;

  let confidence = "low";
  if (verificationComplete && completeness >= 75 && highConflicts === 0) {
    confidence = "high";
  } else if (completeness >= 55 || (verified && completeness >= 45)) {
    confidence = "medium";
  }
  if (highConflicts > 0 && completeness < 65) confidence = "low";

  const issues = device.issues || [];
  const highIssues = issues.filter((issue) => issue.severity === "high").length;

  return {
    completeness,
    completeness_scale: "9 required fields, equal weight",
    missing_fields: missing,
    missing_optional: OPTIONAL_FIELDS.filter((field) => isMissing(device[field])),
    confidence,
    verified,
    verification_complete: verificationComplete,
    review_required: highConflicts > 0 || highIssues > 0,
    issue_count: issues.length,
    high_issue_count: highIssues,
    issue_codes: [...new Set(issues.map((issue) => issue.code))].sort(),
    issues,
    conflict_count: (device.conflicts || []).length,
    high_conflict_count: highConflicts,
    source_count: arrayify(device.sources).length + (device.enrichment ? 1 : 0),
    last_verified: text(device.last_verified) || null,
    enrichment_match: device.enrichment_match ?? null,
    rejected_enrichment_fields: device.enrichment_rejections || [],
  };
}

function finalizeDevice(device) {
  device.model_numbers = uniqueSorted(device.model_numbers);
  device.sources = uniqueSorted(device.sources);
  device.merged_from = uniqueSorted(device.merged_from);
  device.legacy_slugs = uniqueSorted(device.legacy_slugs);
  device.conflicts = device.conflicts || [];
  device.field_sources = device.field_sources || {};
  device.issues = auditDevice(device);
  device.data_quality = computeDataQuality(device);
  delete device.issues;
  delete device.enrichment_rejections;
}

/* ------------------------------------------------------------------ */
/* Priority queue                                                      */
/* ------------------------------------------------------------------ */

const BRAND_WEIGHT = {
  Samsung: 30,
  Google: 30,
  Oneplus: 26,
  OnePlus: 26,
  Xiaomi: 26,
  Huawei: 22,
  Oppo: 20,
  Vivo: 18,
  Honor: 16,
  Nothing: 16,
  Motorola: 14,
  Sony: 14,
  Realme: 10,
  Asus: 10,
  Nokia: 8,
  Tecno: 6,
  Meizu: 4,
};

function priorityScore(device) {
  let score = BRAND_WEIGHT[device.brand] || 8;
  const title = device.title;

  if (/\bUltra\b/.test(title)) score += 25;
  if (/\bFold\b/.test(title)) score += 20;
  if (/\bFlip\b/.test(title)) score += 15;
  if (/\bPro\b/.test(title)) score += 10;
  if (/\bFE\b/.test(title)) score += 5;
  if (/\bROG\b/.test(title)) score += 12;
  if (/\bFind X/.test(title)) score += 15;
  if (/\bMate\b|\bPura\b/.test(title)) score += 12;
  if (/\bGalaxy S\d/.test(title)) score += 10;
  if (/\bMagic\b/.test(title)) score += 8;
  if (/\bseries\b/i.test(title)) score -= 20;

  if (isMissing(device.android)) score += 8;
  if (isMissing(device.soc)) score += 6;
  if (isMissing(device.kernel)) score += 4;
  if (isMissing(device.released)) score += 3;
  if ((device.merged_from || []).length > 1) score += 15;
  if ((device.conflicts || []).some((conflict) => conflict.severity === "high")) score += 12;
  if (isMissing(device.last_verified)) score += 2;
  if (isVerified(device)) score -= 10;

  const codes = new Set((device.data_quality && device.data_quality.issue_codes) || []);
  if (codes.has("android_invalid") || codes.has("android_out_of_range")) score += 20;
  if (codes.has("android_format")) score += 4;
  if (codes.has("brand_mismatch")) score += 10;
  if (codes.has("verification_incomplete")) score += 8;

  const year = yearOf(device.released);
  if (year === 2026) score += 12;
  else if (year === 2025) score += 8;
  else if (year === 2024) score += 4;
  else if (year === 2021) score -= 4;

  if (/\bPixel (10|11)\b/.test(title)) score += 12;
  if (/\bXiaomi 17\b/.test(title)) score += 12;
  if (/\bGalaxy S26\b/.test(title)) score += 8;

  return Math.round(score);
}

function priorityReasons(device) {
  const reasons = [];
  const codes = new Set((device.data_quality && device.data_quality.issue_codes) || []);
  if ((device.merged_from || []).length > 1) reasons.push("duplicate group");
  if ((device.conflicts || []).some((conflict) => conflict.severity === "high")) reasons.push("high-severity conflict");
  if (codes.has("android_invalid") || codes.has("android_out_of_range")) reasons.push("invalid Android value");
  if (codes.has("android_format")) reasons.push("non-canonical Android format");
  if (codes.has("title_series")) reasons.push("collection page");
  if (codes.has("brand_mismatch")) reasons.push("brand mismatch");
  if (codes.has("verification_incomplete")) reasons.push("incomplete verification");
  if (isMissing(device.android)) reasons.push("missing Android");
  if (isMissing(device.soc)) reasons.push("missing SoC");
  if (isMissing(device.kernel)) reasons.push("missing kernel");
  if (isMissing(device.released)) reasons.push("missing release date");
  return [...new Set(reasons)];
}

/* ------------------------------------------------------------------ */
/* Report                                                              */
/* ------------------------------------------------------------------ */

const OUTPUT_FIELDS = [
  "slug",
  "canonical_slug",
  "title",
  "brand",
  "model_numbers",
  "codename",
  "released",
  "released_detail",
  "android",
  "android_latest",
  "one_ui",
  "os",
  "kernel",
  "soc",
  "ram",
  "ram_options",
  "storage",
  "storage_options",
  "display",
  "display_type",
  "resolution",
  "battery",
  "bootloader",
  "unlock_method",
  "root_methods",
  "status",
  "firmware",
  "known_issues",
  "sources",
  "verified_by",
  "last_verified",
  "verification_notes",
  "fresh",
  "legacy_slugs",
  "merged_from",
  "title_variants",
  "canonical_key",
  "merge_reason",
  "field_sources",
  "conflicts",
  "repaired_fields",
  "data_quality",
  "enrichment",
];

function orderedDevice(device) {
  const out = {};
  for (const field of OUTPUT_FIELDS) {
    if (device[field] !== undefined) out[field] = device[field];
  }
  for (const key of Object.keys(device)) {
    if (key.startsWith("__") || key === "issues" || key === "enrichment_rejections") continue;
    if (!(key in out)) out[key] = device[key];
  }
  return out;
}

const BAD_VALUE_CODES = new Set([
  "android_invalid",
  "android_format",
  "android_out_of_range",
  "android_future",
  "released_invalid",
  "kernel_vague",
  "soc_invalid",
]);

const TAXONOMY_CODES = new Set(["title_series", "title_lowercase", "brand_mismatch", "slug_legacy"]);

const VERIFICATION_CODES = new Set(["unverified", "verification_incomplete"]);

function buildReport({
  indexCount,
  enrichmentRecords,
  usedRecords,
  merged,
  suspects,
  rejectedEnrichments,
  beforeSnapshot,
  normalizations,
}) {
  const allConflicts = merged.flatMap((device) =>
    (device.conflicts || []).map((conflict) => ({
      slug: device.slug,
      title: device.title,
      ...conflict,
    }))
  );
  const allIssues = merged.flatMap((device) =>
    ((device.data_quality && device.data_quality.issues) || []).map((issue) => ({
      slug: device.slug,
      title: device.title,
      ...issue,
    }))
  );

  const badValues = allIssues.filter((issue) => BAD_VALUE_CODES.has(issue.code));
  const taxonomyIssues = allIssues.filter((issue) => TAXONOMY_CODES.has(issue.code));
  const verificationIssues = allIssues.filter((issue) => VERIFICATION_CODES.has(issue.code));

  const missingFieldCounts = {};
  for (const field of [
    "released",
    "android",
    "kernel",
    "soc",
    "bootloader",
    "status",
    "model_numbers",
    "codename",
    "ram",
    "storage",
    "display",
    "battery",
    "last_verified",
    "verified_by",
    "sources",
    "firmware",
    "verification_notes",
    "one_ui",
    "released_detail",
  ]) {
    missingFieldCounts[field] = merged.filter((device) => isMissing(device[field])).length;
  }

  const confidence = { high: 0, medium: 0, low: 0 };
  for (const device of merged) {
    const value = device.data_quality ? device.data_quality.confidence : "low";
    confidence[value] = (confidence[value] || 0) + 1;
  }

  const brandCounts = {};
  for (const device of merged) brandCounts[device.brand] = (brandCounts[device.brand] || 0) + 1;

  const duplicateGroups = merged
    .filter((device) => (device.merged_from || []).length > 1)
    .map((device) => ({
      canonical_slug: device.slug,
      proposed_canonical_slug: device.canonical_slug,
      title: device.title,
      merge_reason: device.merge_reason,
      canonical_key: device.canonical_key,
      members: device.merged_from,
      title_variants: device.title_variants,
      conflicts: (device.conflicts || []).map((conflict) => ({
        field: conflict.field,
        severity: conflict.severity,
        values: conflict.values.map((value) => value.value),
      })),
    }));

  const rejectionCounts = {};
  for (const device of merged) {
    for (const rejection of (device.data_quality && device.data_quality.rejected_enrichment_fields) || []) {
      rejectionCounts[rejection.field] = (rejectionCounts[rejection.field] || 0) + 1;
    }
  }

  const priorityDevices = [...merged]
    .sort((a, b) => priorityScore(b) - priorityScore(a))
    .slice(0, 20)
    .map((device) => ({
      slug: device.slug,
      title: device.title,
      brand: device.brand,
      priority_score: priorityScore(device),
      confidence: device.data_quality.confidence,
      completeness: device.data_quality.completeness,
      reasons: priorityReasons(device),
    }));

  const conflictCounts = { high: 0, medium: 0, low: 0 };
  for (const conflict of allConflicts) conflictCounts[conflict.severity] = (conflictCounts[conflict.severity] || 0) + 1;

  const badValueCounts = { high: 0, medium: 0, low: 0 };
  for (const issue of badValues) badValueCounts[issue.severity] = (badValueCounts[issue.severity] || 0) + 1;

  const releasedYearOnly = allIssues.filter((issue) => issue.code === "released_year_only").length;
  const payloads = enrichmentRecords.filter((record) => Boolean(record.enrichment));

  const afterSnapshot = snapshotFill(merged);
  const fillRates = Object.fromEntries(
    FILL_FIELDS.map((field) => {
      const before = beforeSnapshot[field] || { filled: 0, total: indexCount, rate: 0 };
      const after = afterSnapshot[field] || { filled: 0, total: merged.length, rate: 0 };
      return [
        field,
        {
          before_filled: before.filled,
          before_rate: before.rate,
          after_filled: after.filled,
          after_rate: after.rate,
          delta: Number((after.rate - before.rate).toFixed(4)),
        },
      ];
    })
  );

  const completenessRanking = [...merged]
    .sort((a, b) => b.data_quality.completeness - a.data_quality.completeness || a.title.localeCompare(b.title))
    .slice(0, 20)
    .map((device, index) => ({
      rank: index + 1,
      slug: device.slug,
      title: device.title,
      brand: device.brand,
      completeness: device.data_quality.completeness,
      confidence: device.data_quality.confidence,
      enrichment_match: device.data_quality.enrichment_match,
      missing_fields: device.data_quality.missing_fields,
    }));

  const enrichedDevices = merged.filter((device) => Boolean(device.enrichment));
  const enrichmentCoverage = {
    devices_with_payload: enrichedDevices.length,
    devices_total: merged.length,
    by_brand: Object.fromEntries(
      Object.entries(
        enrichedDevices.reduce((acc, device) => {
          acc[device.brand] = (acc[device.brand] || 0) + 1;
          return acc;
        }, {})
      ).sort((a, b) => b[1] - a[1])
    ),
    mean_match_score: enrichedDevices.length
      ? Number(
          (
            enrichedDevices.reduce((sum, device) => sum + Number(device.enrichment_match || 0), 0) /
            enrichedDevices.length
          ).toFixed(3)
        )
      : 0,
    payload_android_empty: payloads.filter((record) => isMissing(record.enrichment.android)).length,
    payload_battery_is_display: payloads.filter((record) => /\b(AMOLED|OLED|LCD|Hz|nits)\b/i.test(text(record.enrichment.battery))).length,
    payload_os_is_network: payloads.filter((record) => /\b(HSPA|LTE|GSM)\b/i.test(text(record.enrichment.os))).length,
  };

  return {
    generated_at: NOW,
    inputs: {
      index: INDEX_PATH,
      enrichment: ENRICHMENT_PATH,
      min_match: MIN_MATCH,
    },
    outputs: {
      merged: OUT_PATH,
      report: REPORT_PATH,
      redirects: REDIRECTS_PATH,
    },
    policy: {
      dedupe: "normalized model number first (union-find), then canonical title key",
      title_key:
        "brand + title with model/bit qualifiers removed; 5G/Plus/Pro/Ultra/FE/Note are preserved",
      fill: "missing-only; verified values always win; enrichment never overwrites an existing value",
      conflict: "all disagreeing values are preserved in conflicts[] with source and slug",
      completeness: "9 required fields, equal weight",
      confidence:
        "high requires complete verification (verifier + date + firmware + notes), >=75% completeness, and no high conflicts",
      min_enrichment_match: MIN_MATCH,
    },
    counts: {
      index_records: indexCount,
      enrichment_records: enrichmentRecords.length,
      enrichment_payloads: enrichmentRecords.filter((record) => Boolean(record.enrichment)).length,
      enrichment_used: usedRecords.size,
      merged_devices: merged.length,
      duplicate_groups: duplicateGroups.length,
      duplicate_records_removed: indexCount - merged.length,
      conflicts_total: allConflicts.length,
      conflicts_high: conflictCounts.high || 0,
      conflicts_medium: conflictCounts.medium || 0,
      conflicts_low: conflictCounts.low || 0,
      bad_values_total: badValues.length,
      bad_values_high: badValueCounts.high || 0,
      bad_values_medium: badValueCounts.medium || 0,
      bad_values_low: badValueCounts.low || 0,
      released_year_only: releasedYearOnly,
      taxonomy_issues: taxonomyIssues.length,
      slug_mismatches: taxonomyIssues.filter((issue) => issue.code === "slug_legacy").length,
      verification_issues: verificationIssues.length,
      unverified: verificationIssues.filter((issue) => issue.code === "unverified").length,
      confidence,
      average_completeness: Number(
        (merged.reduce((sum, device) => sum + device.data_quality.completeness, 0) / Math.max(merged.length, 1)).toFixed(1)
      ),
    },
    duplicate_groups: duplicateGroups,
    conflicts: allConflicts,
    bad_values: badValues,
    taxonomy_issues: taxonomyIssues,
    verification_issues: verificationIssues,
    missing_field_counts: Object.fromEntries(
      Object.entries(missingFieldCounts).sort((a, b) => b[1] - a[1])
    ),
    brand_counts: brandCounts,
    priority_devices: priorityDevices,
    top_by_completeness: completenessRanking,
    fill_rates: fillRates,
    index_normalizations: normalizations,
    merge_suspects: suspects,
    rejected_enrichments: rejectedEnrichments,
    enrichment: {
      records: enrichmentRecords.length,
      payloads: payloads.length,
      used: usedRecords.size,
      ...enrichmentCoverage,
      empty_android: payloads.filter((record) => isMissing(record.enrichment.android)).length,
      os_is_network: payloads.filter((record) => /\b(HSPA|LTE|5G|GSM)\b/i.test(text(record.enrichment.os))).length,
      battery_is_display: payloads.filter((record) =>
        /\b(AMOLED|OLED|LCD|Hz|nits)\b/i.test(text(record.enrichment.battery))
      ).length,
      no_payload: enrichmentRecords
        .filter((record) => !record.enrichment)
        .map((record) => ({ slug: record.slug, title: record.title, status: record.status || "" })),
      unmatched: enrichmentRecords
        .filter((record) => record.enrichment && !usedRecords.has(record))
        .map((record) => ({
          slug: record.slug,
          title: record.title,
          url: record.enrichment.gsmarena_url || "",
        })),
      rejected_field_counts: rejectionCounts,
    },
  };
}

/* ------------------------------------------------------------------ */
/* Input normalisation + fill-rate snapshot                            */
/* ------------------------------------------------------------------ */

/** Fields tracked for before/after fill-rate reporting. */
const FILL_FIELDS = [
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
  "bootloader",
  "status",
  "codename",
  "sources",
  "firmware",
  "verified_by",
  "last_verified",
];

function snapshotFill(records) {
  const total = records.length;
  const out = {};
  for (const field of FILL_FIELDS) {
    const filled = records.filter((record) => !isMissing(record[field])).length;
    out[field] = { filled, total, rate: total ? Number((filled / total).toFixed(4)) : 0 };
  }
  return out;
}

/**
 * Clean index values in place, without inventing data:
 * - "16 (One UI 8.5)" -> android "16" + one_ui "8.5"
 * - "Android 11"      -> android "11"
 * Verified records are left byte-identical.
 */
function normalizeIndexRecords(records) {
  const changes = [];
  for (const record of records) {
    if (isVerified(record)) continue;
    const original = text(record.android);
    const split = splitAndroidSkin(original);
    if (!split) continue;
    record.android = split.android;
    if (split.one_ui && isMissing(record.one_ui)) record.one_ui = split.one_ui;
    changes.push({ slug: record.slug, field: "android", from: original, to: split.android, one_ui: split.one_ui || "" });
  }
  return changes;
}

/* ------------------------------------------------------------------ */
/* Main                                                                */
/* ------------------------------------------------------------------ */

function main() {
  const indexData = readJson(INDEX_PATH);
  const enrichmentData = readJson(ENRICHMENT_PATH);

  const indexDevices = toArray(indexData);
  const enrichmentRecords = normalizeEnrichmentInput(toArray(enrichmentData));

  // Snapshot the index as-is so the report can show fill rates before/after.
  const beforeSnapshot = snapshotFill(indexDevices);
  const normalizations = normalizeIndexRecords(indexDevices);

  const { groups, suspects } = groupDevices(indexDevices);
  const merged = groups.map((group) => mergeGroup(group));

  const enrichmentIndex = buildEnrichmentIndex(enrichmentRecords);
  const usedRecords = new Set();
  const rejectedEnrichments = [];

  for (const device of merged) {
    if (!NO_ENRICHMENT) applyEnrichment(device, enrichmentIndex, usedRecords, { rejected_enrichments: rejectedEnrichments });
  }

  for (const device of merged) finalizeDevice(device);

  merged.sort((a, b) => a.__order - b.__order);

  const report = buildReport({
    indexCount: indexDevices.length,
    enrichmentRecords,
    usedRecords,
    merged,
    suspects,
    rejectedEnrichments,
    beforeSnapshot,
    normalizations,
  });

  const redirectMap = new Map();
  for (const device of merged) {
    if (device.slug !== device.canonical_slug) {
      redirectMap.set(device.slug, {
        from: device.slug,
        to: device.canonical_slug,
        survivor_slug: device.slug,
        reason: "canonical slug migration",
      });
    }
    for (const legacy of device.legacy_slugs || []) {
      if (legacy === device.canonical_slug) continue;
      redirectMap.set(legacy, {
        from: legacy,
        to: device.canonical_slug,
        survivor_slug: device.slug,
        reason: "duplicate slug merged",
      });
    }
  }
  const redirects = [...redirectMap.values()];

  writeJson(OUT_PATH, merged.map(orderedDevice));
  writeJson(REPORT_PATH, report);
  writeJson(REDIRECTS_PATH, redirects);

  console.error(
    "merge-devices: " +
      indexDevices.length +
      " index records -> " +
      merged.length +
      " devices; duplicate groups=" +
      report.counts.duplicate_groups +
      ", removed=" +
      report.counts.duplicate_records_removed +
      ", conflicts=" +
      report.counts.conflicts_total +
      " (" +
      report.counts.conflicts_high +
      " high); enrichment used=" +
      usedRecords.size +
      "/" +
      enrichmentRecords.filter((record) => Boolean(record.enrichment)).length +
      "; wrote " +
      OUT_PATH +
      ", " +
      REPORT_PATH +
      ", " +
      REDIRECTS_PATH
  );
}

try {
  main();
} catch (error) {
  console.error("merge-devices: " + (error && error.message ? error.message : String(error)));
  process.exitCode = 1;
}
