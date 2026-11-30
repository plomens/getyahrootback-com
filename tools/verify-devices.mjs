#!/usr/bin/env node
/**
 * Stamp official-spec verification onto the device index and pages.
 * Source of truth: tools/official-verifications.json.
 *
 * Usage: node tools/verify-devices.mjs [--dry-run]
 */
import fs from "node:fs";
import path from "node:path";
const ROOT = path.resolve(new URL("..", import.meta.url).pathname);
const MAP = path.join(ROOT, "tools/official-verifications.json");
const INDEX = path.join(ROOT, "public/assets/devices-index.json");
const DRY = process.argv.includes("--dry-run");

const map = JSON.parse(fs.readFileSync(MAP, "utf8"));
const devices = JSON.parse(fs.readFileSync(INDEX, "utf8"));
let updated = 0;

for (const d of devices) {
  const v = map[d.slug];
  if (!v) continue;
  d.android = v.android;
  d.soc = v.soc;
  d.released = v.released;
  d.display = v.display;
  d.memory = v.memory;
  d.battery = v.battery;
  d.official_spec_url = v.official_spec_url;
  d.spec_source = v.official_spec_url;
  d.spec_checked = v.verified_on;
  d.last_verified = v.verified_on;
  d.verified_by = "Unbolt Lab — official manufacturer spec sheet";
  d.verified = true;
  d.fresh = "ok";
  d.enrichment_status = "official-verified";
  updated++;

  const page = path.join(ROOT, "public/devices", d.slug, "index.html");
  if (!fs.existsSync(page)) continue;
  let html = fs.readFileSync(page, "utf8");
  html = html.replace(
    /<span class="fresh-badge[^"]*">[^<]*<\/span>/,
    `<span class="fresh-badge ok">verified · official specs · ${v.verified_on}</span>`,
  );
  const source = `                            <li>\n                              <strong>Official specifications:</strong> <a href="${v.official_spec_url}" target="_blank" rel="noopener noreferrer">${v.title}</a> — cross-checked ${v.verified_on}.\n                            </li>\n`;
  if (!html.includes(v.official_spec_url)) {
    if (v.official_spec_url.includes("samsung.com")) {
      html = html.replace(/https:\/\/www\.samsung\.com[^"<\s]*/g, v.official_spec_url);
    } else if (v.official_spec_url.includes("store.google.com")) {
      html = html.replace(/https:\/\/store\.google\.com[^"<\s]*/g, v.official_spec_url);
    }
    html = html.replace(/(<h2 id="sources">\s*<ul>)/, `$1\n${source}`);
  }
  const specs = `<h2 id="official-specs">\nOfficial specifications\n</h2>\n<ul>\n<li><strong>Display:</strong> ${v.display}</li>\n<li><strong>Memory:</strong> ${v.memory}</li>\n<li><strong>Battery:</strong> ${v.battery}</li>\n<li><strong>Source:</strong> <a href="${v.official_spec_url}" target="_blank" rel="noopener noreferrer">${v.title} — official specs</a> (checked ${v.verified_on})</li>${v.notes ? `<li><strong>Note:</strong> ${v.notes}</li>` : ""}\n</ul>\n`;
  if (html.includes('id="official-specs"')) {
    html = html.replace(/<h2 id="official-specs">[\s\S]*?<\/ul>\n/, specs);
  } else {
    html = html.replace(/(<h2 id="root-methods-what-works">)/, specs + '$1');
  }
  html = html.replace('Specifications cross-checked against GSMArena (facts only; no page text is copied).', 'Community cross-check: GSMArena (facts only; no page text is copied).');
  if (!DRY) fs.writeFileSync(page, html);
}
if (!DRY) fs.writeFileSync(INDEX, JSON.stringify(devices, null, 2) + "\n");

// The verified index page is generated from the same index, so its counts and
// rows can never drift from the verification data.
const esc = (v) => String(v ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;")
  .replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const listPage = path.join(ROOT, "public/devices/verified/index.html");
if (fs.existsSync(listPage)) {
  let html = fs.readFileSync(listPage, "utf8");
  const verified = devices.filter((d) => d.verified).sort((a, b) => a.title.localeCompare(b.title));
  const stubs = devices.length - verified.length;
  html = html.replace(/\d+ verified, \d+ stubs awaiting an official source\./,
    `${verified.length} verified, ${stubs} stubs awaiting an official source.`);
  const rows = verified.map((d) => `<tr><td><a href="../${esc(d.slug)}/">${esc(d.title)}</a></td>`
    + `<td>${esc(d.android)}</td><td>${esc(d.soc)}</td><td>${esc(d.display)}</td>`
    + `<td>${esc(d.memory)}</td><td>${esc(d.battery)}</td>`
    + `<td><a href="${esc(d.official_spec_url)}" target="_blank" rel="noopener noreferrer">official</a></td>`
    + `<td>${esc(d.spec_checked)}</td></tr>`).join("\n");
  html = html.replace(/(<tbody>)[\s\S]*?(<\/tbody>)/, (_m, a, b) => `${a}\n${rows}\n${b}`);
  if (!DRY) fs.writeFileSync(listPage, html);
}
console.log(`${DRY ? "would verify" : "verified"} ${updated} devices`);
