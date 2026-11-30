#!/usr/bin/env node
/**
 * Build /devices/index.html from the merged device dataset.
 *
 * Every merged slug has a page under public/devices/<slug>/index.html, so the
 * list can show all 270 canonical devices instead of the old 137-card subset.
 */
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(new URL("..", import.meta.url).pathname);
const DATA = process.argv[2] || path.join(ROOT, "public", "assets", "devices-index.json");
const PAGE = process.argv[3] || path.join(ROOT, "public", "devices", "index.html");

const devices = JSON.parse(fs.readFileSync(DATA, "utf8"));
const html = fs.readFileSync(PAGE, "utf8");

const BRAND_ORDER = [
  "Asus", "Google", "Honor", "Huawei", "Meizu", "Motorola", "Nokia", "Nothing",
  "Oneplus", "Oppo", "Realme", "Samsung", "Sony", "Tecno", "Vivo", "Xiaomi",
];

const byBrand = new Map();
for (const d of devices) {
  const b = d.brand || "Other";
  if (!byBrand.has(b)) byBrand.set(b, []);
  byBrand.get(b).push(d);
}
for (const list of byBrand.values()) {
  list.sort((a, b) => String(a.title).localeCompare(String(b.title)));
}

const normBrand = (b) => String(b || "").toLowerCase().replace(/[^a-z]/g, "");
const brandRank = (b) => {
  const i = BRAND_ORDER.findIndex((o) => normBrand(o) === normBrand(b));
  return i < 0 ? 998 : i;
};

// Order by the canonical list, then anything unknown alphabetically. Keys come
// from the data so a casing change ("Oneplus" vs "OnePlus") can never drop a brand.
const brands = [...byBrand.keys()].sort(
  (a, b) => brandRank(a) - brandRank(b) || String(a).localeCompare(String(b)),
);

function esc(s) {
  return String(s == null ? "" : s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function card(d) {
  const android = d.android && d.android !== "—" ? d.android : "—";
  const soc = d.soc && d.soc !== "—" ? d.soc : "—";
  const fresh = ["ok", "stale", "unknown"].includes(d.fresh) ? d.fresh : "unknown";
  const freshTitle = fresh === "ok" ? "verified recently" : fresh === "stale" ? "needs re-verification" : "unverified stub — community data needed";
  return `<a class="track blue" href="${esc(d.slug)}/">
  <div class="track-top">
    <span class="track-name">${esc(d.title)}</span>
    <span class="status public"><span class="led"></span>documented</span>
    <span class="card-fresh ${fresh}" title="${freshTitle}"></span>
  </div>
  <p>${esc(android)} · ${esc(soc)}</p>
  <p class="track-sub">${esc(d.status || "—")}</p>
  <span class="track-go">Open Device →</span></a>`;
}

const tabs = brands.map((b, i) => {
  const slug = esc(b.toLowerCase());
  return `<button class="brand-tab${i === 0 ? " active" : ""}" id="tab-${slug}" data-brand="${slug}" type="button" role="tab" aria-controls="panel-${slug}" aria-selected="${i === 0 ? "true" : "false"}" tabindex="${i === 0 ? "0" : "-1"}">${esc(b)}</button>`;
}).join("");

const panels = brands.map((b, i) => {
  const list = byBrand.get(b);
  const slug = esc(b.toLowerCase());
  return `<section class="brand-panel" id="panel-${slug}" role="tabpanel" aria-labelledby="tab-${slug}" data-brand="${slug}" tabindex="0"${i === 0 ? "" : " hidden"}>
  <div class="track-grid">
    ${list.map(card).join("\n    ")}
  </div>
</section>`;
}).join("\n");

const generated = `<div class="brand-tabs" id="brand-tabs" role="tablist" aria-label="Device brands">
${tabs}
</div>
${panels}
`;

const start = html.indexOf('<div class="brand-tabs" id="brand-tabs"');
const end = html.indexOf("</article>", start);
if (start < 0 || end < 0) throw new Error("could not find brand-tabs/article markers");

let out = html.slice(0, start) + generated + html.slice(end);

// Refresh the headline count and the lead copy.
out = out.replace(/270 devices across 16 brands/g, `${devices.length} devices across ${brands.length} brands`);
out = out.replace(/274 devices across 16 brands/g, `${devices.length} devices across ${brands.length} brands`);
out = out.replace(/137 devices across 16 brands/g, `${devices.length} devices across ${brands.length} brands`);

fs.writeFileSync(PAGE, out);
console.log(`wrote ${PAGE}: ${devices.length} devices, ${brands.length} brands, ${tabs.split("<button").length - 1} tabs`);
