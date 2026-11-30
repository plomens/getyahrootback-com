#!/usr/bin/env node
/** Merge a verified batch JSON array into tools/official-verifications.json. */
import fs from "node:fs";
const [batch] = process.argv.slice(2);
if (!batch) { console.error("usage: merge-verification-batch.mjs <batch.json>"); process.exit(2); }
const target = "tools/official-verifications.json";
const map = JSON.parse(fs.readFileSync(target, "utf8"));
const idx = JSON.parse(fs.readFileSync("public/assets/devices-index.json", "utf8"));
const titles = Object.fromEntries(idx.map((d) => [d.slug, d.title]));
const rows = JSON.parse(fs.readFileSync(batch, "utf8"));
let added = 0;
for (const r of rows) {
  if (!r.slug || !r.official_spec_url || r.confidence === "low") continue;
  map[r.slug] = {
    title: r.title || titles[r.slug] || map[r.slug]?.title || r.slug,
    official_spec_url: r.official_spec_url,
    android: r.android || "",
    soc: r.soc || "",
    released: r.released || r.released_year || "",
    display: r.display || "",
    memory: r.memory || "",
    battery: typeof (r.battery ?? r.battery_mah) === "number" ? (r.battery ?? r.battery_mah) + " mAh" : (r.battery || r.battery_mah || ""),
    verified_on: r.verified_on || "2026-10-30",
    notes: r.notes || ""
  };
  added++;
}
fs.writeFileSync(target, JSON.stringify(map, null, 2) + "\n");
console.log("merged", added, "of", rows.length);
