#!/usr/bin/env node
/**
 * Enrich the GetYahRootBack device wiki from GSMArena device pages.
 *
 * Usage:
 *   node tools/enrich-devices.mjs \
 *     --index ../devices-index.json \
 *     --sitemap ../gsm-phones.xml \
 *     --out ../devices-enriched.json \
 *     --cache ../gsm-cache \
 *     --delay 1500
 *
 * Optional:
 *   --min-score 0.75      Minimum title-match score to accept a page (default 0.75).
 *   --year-tolerance 1    Allowed |wiki year - GSMArena year| (default 1).
 *   --max-tries 3         Candidate pages to try per device before giving up.
 *   --limit N             Stop after N accepted devices (smoke tests).
 *   --brand Samsung       Only process one brand.
 *   --dry-run             Match only; do not fetch or write payloads.
 *   --refresh             Ignore the disk cache and re-fetch.
 *
 * Politeness:
 * - Only pages listed in the official sitemap are fetched; robots.txt disallows
 *   /res.php3 (search) and the forum/news paths, which are never used here.
 * - Serial requests, `--delay` ms apart (default 1500), identifying user agent,
 *   on-disk cache so re-runs are free.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  findBestCandidate,
  brandMatches,
  loadSitemap,
  parseDevicePage,
  numbersCompatible,
  titleScore,
  yearOf,
} from "./lib/gsmarena.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "..");

const args = parseArgs(process.argv.slice(2));
const INDEX = path.resolve(args.index || path.join(REPO_ROOT, "..", "devices-index.json"));
const SITEMAP = path.resolve(args.sitemap || path.join(REPO_ROOT, "..", "gsm-phones.xml"));
const OUT = path.resolve(args.out || path.join(REPO_ROOT, "..", "devices-enriched.json"));
const CACHE = path.resolve(args.cache || path.join(REPO_ROOT, "..", "gsm-cache"));
const LIMIT = Number(args.limit || 0);
const DELAY_MS = Number(args.delay ?? 1500);
const MIN_SCORE = Number(args["min-score"] ?? 0.75);
const YEAR_TOLERANCE = Number(args["year-tolerance"] ?? 1);
const MAX_TRIES = Math.max(1, Number(args["max-tries"] ?? 3));
const MAX_RETRY_AFTER = Math.max(0, Number(args["max-retry-after"] ?? 0));
const BRAND = args.brand || "";
const DRY_RUN = args["dry-run"] === "true" || args["dry-run"] === true;
const REFRESH = args.refresh === "true" || args.refresh === true;
const UA = "UnboltWiki/1.0 (+https://getyahrootback.admindashboard.dev; device-spec enrichment)";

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
    if (next !== undefined && !next.startsWith("--")) {
      out[key] = next;
      i++;
    } else {
      out[key] = true;
    }
  }
  return out;
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/* ------------------------------------------------------------------ */
/* Fetch with disk cache + rate limit                                  */
/* ------------------------------------------------------------------ */

fs.mkdirSync(CACHE, { recursive: true });

const fetchState = { network: 0, cache: 0, lastAt: 0, blockedUntil: 0 };

class RateLimitedError extends Error {
  constructor(url, retryAfter) {
    super(`HTTP 429 for ${url} (retry after ${retryAfter}s)`);
    this.name = "RateLimitedError";
    this.retryAfter = retryAfter;
  }
}

function cacheFile(url) {
  return path.join(CACHE, url.replace(/^https?:\/\//, "").replace(/[^a-zA-Z0-9._-]+/g, "_"));
}

async function fetchCached(url) {
  const file = cacheFile(url);
  if (!REFRESH && fs.existsSync(file)) {
    const html = fs.readFileSync(file, "utf8");
    if (html.length > 500) {
      fetchState.cache++;
      return { html, cached: true };
    }
  }

  // A 429 is a site-wide signal, not a per-URL one: stop the run instead of
  // hammering the next device. Retry-After is honoured up to MAX_RETRY_AFTER.
  if (fetchState.blockedUntil > Date.now()) {
    throw new RateLimitedError(url, Math.round((fetchState.blockedUntil - Date.now()) / 1000));
  }

  // Serialise requests and honour the delay between *network* calls.
  const wait = DELAY_MS - (Date.now() - fetchState.lastAt);
  if (wait > 0) await sleep(wait);

  fetchState.lastAt = Date.now();
  const res = await fetch(url, {
    headers: {
      "user-agent": UA,
      accept: "text/html,application/xhtml+xml",
      "accept-language": "en-US,en;q=0.9",
    },
    signal: AbortSignal.timeout(30000),
  });
  fetchState.network++;

  if (res.status === 429) {
    const retryAfter = Number(res.headers.get("retry-after") || 0) || 3600;
    // Only wait in-process if the site asks for a short pause. A long
    // Retry-After (GSMArena sends 36000s) means "stop", so we park the whole
    // run for an hour and let the cached devices finish without new requests.
    const parkSeconds = retryAfter <= MAX_RETRY_AFTER ? retryAfter : 3600;
    fetchState.blockedUntil = Date.now() + parkSeconds * 1000;
    throw new RateLimitedError(url, retryAfter);
  }
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);

  const html = await res.text();
  if (html.length < 500) throw new Error(`short response (${html.length} bytes) for ${url}`);
  fs.writeFileSync(file, html);
  return { html, cached: false };
}

/* ------------------------------------------------------------------ */
/* Matching                                                            */
/* ------------------------------------------------------------------ */

const index = JSON.parse(fs.readFileSync(INDEX, "utf8"));
const sitemap = loadSitemap(fs.readFileSync(SITEMAP, "utf8"));
const byPrefix = new Map();
for (const entry of sitemap) {
  const prefix = entry.slug.toLowerCase().split("_")[0] + "_";
  if (!byPrefix.has(prefix)) byPrefix.set(prefix, []);
  byPrefix.get(prefix).push(entry);
}

console.error(
  `Loaded ${index.length} wiki devices and ${sitemap.length} GSMArena device pages ` +
    `(min-score=${MIN_SCORE}, year-tolerance=${YEAR_TOLERANCE}, delay=${DELAY_MS}ms)`
);

const devices = BRAND ? index.filter((device) => String(device.brand).toLowerCase() === BRAND.toLowerCase()) : index;

const report = {
  generated_at: new Date().toISOString(),
  inputs: { index: INDEX, sitemap: SITEMAP, out: OUT, cache: CACHE },
  policy: {
    min_score: MIN_SCORE,
    year_tolerance: YEAR_TOLERANCE,
    max_tries: MAX_TRIES,
    delay_ms: DELAY_MS,
    brand_filtered: true,
    source: "GSMArena sitemap device pages only",
  },
  counts: {
    devices: devices.length,
    accepted: 0,
    fetched_network: 0,
    fetched_cache: 0,
    no_candidate: 0,
    rejected_number: 0,
    rejected_low_score: 0,
    rejected_year: 0,
    blocked: 0,
    failed: 0,
  },
  weak: [],
  failed: [],
  accepted: [],
  dry_run: DRY_RUN,
};

const enriched = [];

for (const [position, device] of devices.entries()) {
  if (LIMIT && report.counts.accepted >= LIMIT) break;
  const brandCandidates = sitemap.filter((entry) => brandMatches(entry.url, device.brand));
  const ranked = brandCandidates
    .map((entry) => ({ entry, score: titleScore(device.title, entry.title) }))
    .sort((a, b) => b.score - a.score);

  const gate = findBestCandidate(device, brandCandidates, {
    minScore: MIN_SCORE,
    yearTolerance: YEAR_TOLERANCE,
  });

  if (!gate.candidate) {
    report.counts.no_candidate++;
    report.weak.push({ slug: device.slug, title: device.title, reason: "no_candidate", best: 0, url: "" });
    enriched.push({ ...device, enrichment: null, enrichment_status: "no_candidate" });
    continue;
  }

  if (gate.reason === "model-number mismatch") {
    report.counts.rejected_number++;
    report.weak.push({
      slug: device.slug,
      title: device.title,
      reason: "model-number mismatch",
      best: Number(gate.score.toFixed(3)),
      url: gate.candidate.url,
      page: gate.candidate.title,
    });
    enriched.push({ ...device, enrichment: null, enrichment_status: "rejected_number" });
    continue;
  }

  if (gate.reason) {
    report.counts.rejected_low_score++;
    report.weak.push({
      slug: device.slug,
      title: device.title,
      reason: gate.reason,
      best: Number(gate.score.toFixed(3)),
      url: gate.candidate.url,
      page: gate.candidate.title,
    });
    enriched.push({ ...device, enrichment: null, enrichment_status: "rejected_low_score" });
    continue;
  }

  // Try the best few candidates that pass the numeric gate; stop at the first
  // page whose release year is compatible with the wiki record.
  const attempts = ranked
    .filter(
      (item) =>
        item.score >= MIN_SCORE &&
        numbersCompatible(device.title, item.entry.title) &&
        !/-(pictures|review|compare|news|opinions|related|price)$/i.test(item.entry.slug)
    )
    .slice(0, MAX_TRIES);

  if (!attempts.length) {
    report.counts.rejected_low_score++;
    report.weak.push({
      slug: device.slug,
      title: device.title,
      reason: "no candidate above min-score",
      best: Number(ranked[0]?.score.toFixed(3) || 0),
      url: ranked[0]?.entry.url || "",
    });
    enriched.push({ ...device, enrichment: null, enrichment_status: "rejected_low_score" });
    continue;
  }

  if (DRY_RUN) {
    report.accepted.push({
      slug: device.slug,
      title: device.title,
      url: attempts[0].entry.url,
      page: attempts[0].entry.title,
      score: Number(attempts[0].score.toFixed(3)),
    });
    report.counts.accepted++;
    enriched.push({ ...device, enrichment: null, enrichment_status: "dry_run" });
    continue;
  }

  let accepted = false;
  let deviceBlocked = false;
  const yearRejects = [];
  for (const attempt of attempts) {
    let html;
    let fromCache = false;
    try {
      ({ html, cached: fromCache } = await fetchCached(attempt.entry.url));
    } catch (error) {
      if (error && error.name === "RateLimitedError") {
        report.status = "blocked";
        report.blocked = report.blocked || {
          at: new Date().toISOString(),
          url: attempt.entry.url,
          retry_after_seconds: error.retryAfter,
          message: String(error.message),
          note:
            "GSMArena returned HTTP 429. The run stops fetching, but keeps enriching from cached pages.",
        };
        deviceBlocked = true;
        break;
      }
      report.counts.failed++;
      report.failed.push({
        slug: device.slug,
        title: device.title,
        url: attempt.entry.url,
        error: String(error && error.message ? error.message : error),
      });
      continue;
    }

    const specs = parseDevicePage(html, attempt.entry.url);
    const deviceYear = yearOf(device.released);
    const pageYear = yearOf(specs.released_iso || specs.released);
    if (deviceYear && pageYear && Math.abs(deviceYear - pageYear) > YEAR_TOLERANCE) {
      yearRejects.push({ url: attempt.entry.url, page: specs.gsmarena_title, page_year: pageYear, wiki_year: deviceYear });
      continue;
    }

    enriched.push({
      ...device,
      enrichment_status: "matched",
      enrichment_match_score: Number(attempt.score.toFixed(3)),
      enrichment: { ...specs, match_score: Number(attempt.score.toFixed(3)) },
    });
    report.counts.accepted++;
    report.accepted.push({
      slug: device.slug,
      title: device.title,
      url: attempt.entry.url,
      page: specs.gsmarena_title,
      score: Number(attempt.score.toFixed(3)),
      cached: fromCache,
    });
    if (position % 10 === 0) {
      console.error(`[${position + 1}/${devices.length}] ${device.title} -> ${specs.gsmarena_title} (${attempt.score.toFixed(2)})`);
    }
    accepted = true;
    break;
  }

  if (accepted) continue;
  if (deviceBlocked) {
    report.counts.blocked = (report.counts.blocked || 0) + 1;
    enriched.push({ ...device, enrichment: null, enrichment_status: "blocked" });
    continue;
  }

  if (yearRejects.length) {
    report.counts.rejected_year++;
    report.weak.push({
      slug: device.slug,
      title: device.title,
      reason: "release-year mismatch",
      best: Number(attempts[0].score.toFixed(3)),
      url: attempts[0].entry.url,
      page: yearRejects[0].page,
      wiki_year: yearRejects[0].wiki_year,
      page_year: yearRejects[0].page_year,
    });
    enriched.push({ ...device, enrichment: null, enrichment_status: "rejected_year" });
  } else {
    // Every attempt failed at the network/parse layer.
    enriched.push({ ...device, enrichment: null, enrichment_status: "failed" });
  }
}

report.counts.fetched_network = fetchState.network;
report.counts.fetched_cache = fetchState.cache;

// Keep the output aligned with the index even when the run stops early
// (429 or --limit), so a later run can resume from the cache.
for (let i = enriched.length; i < devices.length; i++) {
  enriched.push({ ...devices[i], enrichment: null, enrichment_status: "not_processed" });
}

report.counts.weak = report.weak.length;
report.counts.unmatched = enriched.filter((record) => !record.enrichment).length;
report.counts.not_processed = enriched.filter((record) => record.enrichment_status === "not_processed").length;
report.status = report.status || "ok";

// Field fill rates inside the accepted payloads (not the merged dataset).
const payloads = enriched.filter((record) => record.enrichment);
const FIELDS = [
  "android",
  "one_ui",
  "soc",
  "battery",
  "display",
  "resolution",
  "internal",
  "ram",
  "released_iso",
  "models",
];
report.field_fill = Object.fromEntries(
  FIELDS.map((field) => {
    const filled = payloads.filter((record) => {
      const value = record.enrichment[field];
      return Array.isArray(value) ? value.length > 0 : Boolean(value);
    }).length;
    return [field, { filled, total: payloads.length, rate: payloads.length ? Number((filled / payloads.length).toFixed(4)) : 0 }];
  })
);

if (!DRY_RUN) {
  fs.writeFileSync(OUT, JSON.stringify(enriched, null, 2) + "\n");
  fs.writeFileSync(OUT.replace(/\.json$/, "-report.json"), JSON.stringify(report, null, 2) + "\n");
  console.error(`Wrote ${OUT}`);
}

console.error(
  `matched=${report.counts.accepted} weak=${report.counts.weak} ` +
    `(no_candidate=${report.counts.no_candidate} low_score=${report.counts.rejected_low_score} ` +
    `number=${report.counts.rejected_number} year=${report.counts.rejected_year}) ` +
    `failed=${report.counts.failed} network=${fetchState.network} cache=${fetchState.cache}`
);

if (DRY_RUN) {
  console.log(
    JSON.stringify(
      {
        counts: report.counts,
        accepted: report.accepted,
        weak: report.weak,
      },
      null,
      2
    )
  );
}
