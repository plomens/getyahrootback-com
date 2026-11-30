#!/usr/bin/env node
/**
 * Unit tests for the GSMArena parser + matcher.
 *
 *   node tools/test-enrich-parser.mjs
 *
 * Fixtures are three real GSMArena device pages saved on 2026-10-28
 * (tools/fixtures/gsmarena/), chosen to cover the failure modes of the old
 * parser:
 *   - Asus Zenfone 12 Ultra: modern page, data-spec on every row, brief block
 *   - Samsung Galaxy S24 Ultra: One UI in the OS cell, "SM-S928B/DS" model
 *   - Huawei Mate 60: HarmonyOS only, so `android` must stay empty
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  clean,
  parseDevicePage,
  parseReleaseDate,
  parseOs,
  parseMemory,
  parseModels,
  titleScore,
  numbersCompatible,
  findBestCandidate,
  loadSitemap,
  brandMatches,
  stripQualifiers,
} from "./lib/gsmarena.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FIXTURES = path.join(__dirname, "fixtures", "gsmarena");

let passed = 0;
const failures = [];

function test(name, fn) {
  try {
    fn();
    passed++;
  } catch (error) {
    failures.push({ name, error });
  }
}

function fixture(name) {
  const file = path.join(FIXTURES, name);
  const html = fs.readFileSync(file, "utf8");
  return parseDevicePage(html, "https://www.gsmarena.com/" + name);
}

/* ------------------------------------------------------------------ */
/* Helpers                                                            */
/* ------------------------------------------------------------------ */

test("clean() drops <sup>2</sup> instead of leaving 'cm 2'", () => {
  assert.equal(clean("111.0 cm<sup>2</sup> (~88%)"), "111.0 cm (~88%)");
});

test("clean() decodes the entities GSMArena uses", () => {
  assert.equal(clean("A&nbsp;B &amp; C &quot;D&quot; &#39;E&#39;"), "A B & C \"D\" 'E'");
});

test("parseReleaseDate() handles day, month and year precision", () => {
  assert.deepEqual(parseReleaseDate("2025, February 28"), { iso: "2025-02-28", precision: "day" });
  assert.deepEqual(parseReleaseDate("2025, February"), { iso: "2025-02", precision: "month" });
  assert.deepEqual(parseReleaseDate("2025"), { iso: "2025", precision: "year" });
  assert.deepEqual(parseReleaseDate(""), { iso: "", precision: "" });
});

test("parseOs() splits launch Android, latest Android and One UI", () => {
  const os = parseOs("Android 14, upgradable to Android 17, up to 7 major OS updates, One UI 9");
  assert.equal(os.android, "14");
  assert.equal(os.android_latest, "17");
  assert.equal(os.one_ui, "9");
  assert.equal(os.os_family, "Android");
});

test("parseOs() does not invent Android for HarmonyOS", () => {
  const os = parseOs("HarmonyOS 4.0");
  assert.equal(os.android, "");
  assert.equal(os.os_family, "HarmonyOS");
});

test("parseMemory() takes the base config, not the maximum", () => {
  const memory = parseMemory("256GB 12GB RAM, 512GB 16GB RAM");
  assert.equal(memory.ram, "12 GB");
  assert.deepEqual(memory.ram_options, ["12 GB", "16 GB"]);
  assert.equal(memory.storage, "256 GB");
  assert.deepEqual(memory.storage_options, ["256 GB", "512 GB"]);
});

test("parseMemory() handles 1TB and repeated RAM values", () => {
  const memory = parseMemory("256GB 12GB RAM, 512GB 12GB RAM, 1TB 12GB RAM");
  assert.deepEqual(memory.ram_options, ["12 GB"]);
  assert.deepEqual(memory.storage_options, ["256 GB", "512 GB", "1 TB"]);
});

test("parseModels() keeps SM-S928B/DS as one model", () => {
  const models = parseModels("SM-S928B, SM-S928B/DS, SM-S928U");
  assert.deepEqual(models, ["SM-S928B", "SM-S928B/DS", "SM-S928U"]);
});

/* ------------------------------------------------------------------ */
/* Fixture 1 — Asus Zenfone 12 Ultra                                  */
/* ------------------------------------------------------------------ */

const zenfone = fixture("www.gsmarena.com_asus_zenfone_12_ultra-13653.php");

test("zenfone: android is 15, not empty", () => {
  assert.equal(zenfone.android, "15");
  assert.equal(zenfone.android_latest, "16");
});

test("zenfone: os is the Platform/OS cell, not the network speed cell", () => {
  assert.match(zenfone.os, /^Android 15/);
  assert.doesNotMatch(zenfone.os, /HSPA|LTE|GSM/);
});

test("zenfone: battery is 5500 mAh, not the display panel", () => {
  assert.equal(zenfone.battery, "5500 mAh");
  assert.doesNotMatch(zenfone.battery, /AMOLED|Hz|nits/);
});

test("zenfone: display is inches only", () => {
  assert.equal(zenfone.display, '6.78"');
  assert.equal(zenfone.display_type, "LTPO AMOLED, 144Hz, HDR10, 1600 nits (HBM), 2500 nits (peak)");
});

test("zenfone: resolution is WxH", () => {
  assert.equal(zenfone.resolution, "1080x2400");
});

test("zenfone: soc drops the process node", () => {
  assert.equal(zenfone.soc, "Qualcomm SM8750-AB Snapdragon 8 Elite");
});

test("zenfone: ram is the base 12 GB, options include 16 GB", () => {
  assert.equal(zenfone.ram, "12 GB");
  assert.deepEqual(zenfone.ram_options, ["12 GB", "16 GB"]);
  assert.equal(zenfone.internal, "256GB 12GB RAM, 512GB 16GB RAM");
});

test("zenfone: released keeps the day", () => {
  assert.equal(zenfone.released, "2025, February 28");
  assert.equal(zenfone.released_iso, "2025-02-28");
  assert.equal(zenfone.released_precision, "day");
});

test("zenfone: models are the Misc/Models list", () => {
  assert.deepEqual(zenfone.models, ["AI2501", "AI2501H", "I2501C", "AI2501B"]);
});

test("zenfone: no field contains another field's data", () => {
  for (const field of ["android", "soc", "battery", "ram", "storage", "resolution", "models", "os"]) {
    const value = zenfone[field];
    if (typeof value !== "string") continue;
    assert.doesNotMatch(value, /screen-to-body ratio|ppi density/i, `${field} leaked display summary text`);
  }
});

/* ------------------------------------------------------------------ */
/* Fixture 2 — Samsung Galaxy S24 Ultra                               */
/* ------------------------------------------------------------------ */

const s24 = fixture("www.gsmarena.com_samsung_galaxy_s24_ultra-12771.php");

test("s24: One UI is parsed separately from Android", () => {
  assert.equal(s24.android, "14");
  assert.equal(s24.android_latest, "17");
  assert.equal(s24.one_ui, "9");
});

test("s24: battery is Li-Ion 5000 mAh", () => {
  assert.equal(s24.battery, "Li-Ion 5000 mAh");
});

test("s24: display and resolution", () => {
  assert.equal(s24.display, '6.8"');
  assert.equal(s24.resolution, "1440x3120");
});

test("s24: models keep the /DS variant and no 'DS' fragment", () => {
  assert.ok(s24.models.includes("SM-S928B/DS"));
  assert.ok(!s24.models.includes("DS"));
});

/* ------------------------------------------------------------------ */
/* Fixture 3 — Huawei Mate 60 (HarmonyOS)                             */
/* ------------------------------------------------------------------ */

const mate60 = fixture("www.gsmarena.com_huawei_mate_60-12539.php");

test("mate60: android stays empty for a HarmonyOS device", () => {
  assert.equal(mate60.os_family, "HarmonyOS");
  assert.equal(mate60.android, "");
});

test("mate60: hardware fields still parse", () => {
  assert.equal(mate60.soc, "Kirin 9000S");
  assert.equal(mate60.battery, "Li-Po 4750 mAh");
  assert.equal(mate60.display, '6.69"');
  assert.equal(mate60.ram, "12 GB");
});

/* ------------------------------------------------------------------ */
/* Matching                                                           */
/* ------------------------------------------------------------------ */

test("stripQualifiers() removes model/bit parentheticals", () => {
  assert.equal(stripQualifiers("Samsung Galaxy Z Fold 6 (SM-F956B, bit 2)"), "Samsung Galaxy Z Fold 6");
  assert.equal(stripQualifiers("Motorola Moto G (2026)"), "Motorola Moto G (2026)");
});

test("titleScore() is 1.0 for the same model", () => {
  assert.equal(titleScore("Samsung Galaxy S24 Ultra", "Samsung Galaxy S24 Ultra"), 1);
});

test("titleScore() penalises an extra variant marker", () => {
  assert.ok(titleScore("Samsung Galaxy S24", "Samsung Galaxy S24 Ultra") < 0.75);
  assert.ok(titleScore("Google Pixel 10", "Google Pixel 10 Pro") < 0.75);
});

test("titleScore() ignores 5G, but prefers the page that has it", () => {
  assert.ok(titleScore("Samsung Galaxy A34 5G", "Samsung Galaxy A34") >= 0.75);
  assert.ok(titleScore("Samsung Galaxy A06 5G", "Samsung Galaxy A06 5G") >
    titleScore("Samsung Galaxy A06 5G", "Samsung Galaxy A06"));
});

test("numbersCompatible() rejects the wrong generation", () => {
  assert.equal(numbersCompatible("Google Pixel 10", "Google Pixel 9"), false);
  assert.equal(numbersCompatible("Google Pixel 10 Pro", "Google Pixel 10 Pro"), true);
  assert.equal(numbersCompatible("Samsung Galaxy A34 5G", "Samsung Galaxy A34"), true);
});

test("findBestCandidate() rejects Pixel 10 against the Pixel 9 page", () => {
  const candidates = [
    { url: "https://www.gsmarena.com/google_pixel_9-12861.php", title: "Google Pixel 9" },
    { url: "https://www.gsmarena.com/google_pixel_9_pro-12860.php", title: "Google Pixel 9 Pro" },
  ];
  const result = findBestCandidate({ title: "Google Pixel 10", released: "2025" }, candidates, { minScore: 0.75 });
  assert.equal(result.reason, "model-number mismatch");
});

test("findBestCandidate() rejects collection pages", () => {
  const candidates = [{ url: "https://www.gsmarena.com/samsung_galaxy_s21-10617.php", title: "Samsung Galaxy S21" }];
  const result = findBestCandidate({ title: "Samsung Galaxy S21 series", released: "2021" }, candidates, {
    minScore: 0.75,
  });
  assert.ok(result.reason, "series page must not be accepted");
});

test("findBestCandidate() accepts the 5G page over the 4G page", () => {
  const candidates = [
    { url: "https://www.gsmarena.com/samsung_galaxy_a06-13265.php", title: "Samsung Galaxy A06" },
    { url: "https://www.gsmarena.com/samsung_galaxy_a06_5g-13662.php", title: "Samsung Galaxy A06 5G" },
  ];
  const result = findBestCandidate({ title: "Samsung Galaxy A06 5G", released: "2024" }, candidates, { minScore: 0.75 });
  assert.equal(result.reason, "");
  assert.match(result.candidate.url, /a06_5g/);
});

test("findBestCandidate() matches a qualified wiki title", () => {
  const candidates = [{ url: "https://www.gsmarena.com/samsung_galaxy_z_fold_6-13134.php", title: "Samsung Galaxy Z Fold 6" }];
  const result = findBestCandidate(
    { title: "Samsung Galaxy Z Fold 6 (SM-F956B, bit 2)", released: "2024" },
    candidates,
    { minScore: 0.75 }
  );
  assert.equal(result.reason, "");
});

test("loadSitemap() keeps device pages and drops index pages", () => {
  const xml = `<urlset>
    <url><loc>https://www.gsmarena.com/nokia_3210_(1999)-6.php</loc></url>
    <url><loc>https://www.gsmarena.com/nokia_3210_(1999)-pictures-6.php</loc></url>
    <url><loc>https://www.gsmarena.com/related.php3?idPhone=6</loc></url>
    <url><loc>https://www.gsmarena.com/samsung_galaxy_s24_ultra-12771.php</loc></url>
  </urlset>`;
  const pages = loadSitemap(xml);
  assert.deepEqual(pages.map((page) => page.url), [
    "https://www.gsmarena.com/nokia_3210_(1999)-6.php",
    "https://www.gsmarena.com/samsung_galaxy_s24_ultra-12771.php",
  ]);
});

test("brandMatches() keeps the brand filter but follows sub-brands", () => {
  assert.equal(brandMatches("https://www.gsmarena.com/samsung_galaxy_s24-12771.php", "Samsung"), true);
  assert.equal(brandMatches("https://www.gsmarena.com/google_pixel_9-12861.php", "Samsung"), false);
  assert.equal(brandMatches("https://www.gsmarena.com/oneplus_nord_ce3-12535.php", "Oppo"), true);
  assert.equal(brandMatches("https://www.gsmarena.com/hmd_pulse-13534.php", "Nokia"), true);
});

/* ------------------------------------------------------------------ */
/* Report                                                             */
/* ------------------------------------------------------------------ */

if (failures.length) {
  for (const failure of failures) {
    console.error("FAIL " + failure.name);
    console.error("     " + (failure.error && failure.error.message ? failure.error.message : failure.error));
  }
  console.error(`\n${passed} passed, ${failures.length} failed`);
  process.exitCode = 1;
} else {
  console.log(`ok — ${passed} tests passed`);
}
