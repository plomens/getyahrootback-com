#!/usr/bin/env node
/**
 * Safe, slug-preserving enrichment merge.
 *
 * Keeps the live wiki's 274 URLs exactly as they are. Only fills fields that
 * are currently empty/dash. Never touches verified_by/last_verified.
 */
import fs from "node:fs";
const HOME = process.env.HOME || "/home";

const INDEX = process.argv[2] || HOME + "/devices-index.json";
const ENRICHED = process.argv[3] || HOME + "/devices-enriched.json";
const OUT = process.argv[4] || HOME + "/devices-index-enriched.json";

const index = JSON.parse(fs.readFileSync(INDEX, "utf8"));
const enriched = JSON.parse(fs.readFileSync(ENRICHED, "utf8"));

const norm = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const bySlug = new Map(enriched.map((x) => [x.slug, x]));
const byTitle = new Map(enriched.map((x) => [norm(x.title), x]));

const isBlank = (v) => v == null || v === "" || v === "—" || v === "Android" || /^\d{5,}$/.test(String(v));

let filledAndroid = 0;
let filledSoc = 0;
let filledReleased = 0;
let matched = 0;

const out = index.map((device) => {
  const e = bySlug.get(device.slug) || byTitle.get(norm(device.title));
  if (!e || !e.enrichment) return device;
  matched++;

  const next = { ...device };
  if (isBlank(next.android) && e.enrichment.android) {
    next.android = e.enrichment.one_ui
      ? `${e.enrichment.android} (One UI ${e.enrichment.one_ui})`
      : e.enrichment.android;
    filledAndroid++;
  }
  if (isBlank(next.soc) && e.enrichment.soc) {
    next.soc = e.enrichment.soc;
    filledSoc++;
  }
  if (isBlank(next.released) && e.enrichment.released_iso) {
    next.released = e.enrichment.released_iso.slice(0, 4);
    filledReleased++;
  }

  next.enrichment_status = e.enrichment_status || "matched";
  next.enrichment_match_score = e.enrichment_match_score ?? null;
  next.spec_source = e.enrichment.gsmarena_url || null;
  next.spec_checked = e.enrichment.released ? new Date().toISOString().slice(0, 10) : null;
  return next;
});

fs.writeFileSync(OUT, JSON.stringify(out, null, 2));
console.log(JSON.stringify({
  input: index.length,
  matched,
  filledAndroid,
  filledSoc,
  filledReleased,
  output: OUT,
}, null, 2));
