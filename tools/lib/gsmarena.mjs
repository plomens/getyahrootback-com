/**
 * GSMArena device-page parser + title matcher.
 *
 * Why this exists
 * ---------------
 * The first-generation parser used `tdValue(html, "Type")`, which returns the
 * FIRST `td.ttl` whose text contains "Type". On a GSMArena device page the
 * Display section comes before Battery, so `battery` received
 * "LTPO AMOLED, 144Hz, ..." and `OS` was never matched because the Platform
 * table's label is "OS" but the regex also required the label to be the first
 * thing in the cell (it isn't: the cell wraps an <a>).
 *
 * Real page structure (verified against 78 cached pages, Oct 2026):
 *
 *   <table cellspacing="0">
 *     <tr><th rowspan="4" scope="row">Platform</th>
 *       <td class="ttl"><a ...>OS</a></td>
 *       <td class="nfo" data-spec="os">Android 15, upgradable to Android 16</td>
 *     </tr>
 *     ...
 *
 * So: split the document into tables, take the section name from <th>, then
 * pair each `td.ttl` label with the following `td.nfo` value. `data-spec` is
 * the authoritative key when present (batdescription1, displaysize, ...).
 *
 * The "summary" on modern pages is the `ul.specs-spotlight-features` brief
 * block with `data-spec="*-hl"` spans (released-hl, os-hl, batsize-hl, ...),
 * not the old `div.article-info-line.page-active` (which no longer exists).
 */

const MONTHS = {
  january: 1,
  february: 2,
  march: 3,
  april: 4,
  may: 5,
  june: 6,
  july: 7,
  august: 8,
  september: 9,
  october: 10,
  november: 11,
  december: 12,
};

const NAMED_ENTITIES = {
  "&nbsp;": " ",
  "&#160;": " ",
  "&amp;": "&",
  "&quot;": '"',
  "&#34;": '"',
  "&#39;": "'",
  "&apos;": "'",
  "&lt;": "<",
  "&gt;": ">",
  "&thinsp;": " ",
  "&#8201;": " ",
  "&Prime;": '"',
  "&#8243;": '"',
  "&prime;": "'",
  "&ndash;": "-",
  "&mdash;": "-",
  "&hellip;": "...",
  "&euro;": "EUR",
  "&pound;": "GBP",
  "&dollar;": "$",
  "&#36;": "$",
};

/** Strip tags, decode the entities GSMArena actually uses, collapse space. */
export function clean(input) {
  let value = String(input == null ? "" : input);
  // <sup>2</sup> must not become "cm 2": drop sup/sub content entirely.
  value = value.replace(/<sup[^>]*>[\s\S]*?<\/sup>/gi, "");
  value = value.replace(/<br\s*\/?>/gi, " ");
  value = value.replace(/<[^>]+>/g, " ");
  for (const [entity, replacement] of Object.entries(NAMED_ENTITIES)) {
    value = value.split(entity).join(replacement);
  }
  value = value.replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)));
  return value.replace(/\s+/g, " ").trim();
}

/* ------------------------------------------------------------------ */
/* Table parsing                                                       */
/* ------------------------------------------------------------------ */

/**
 * @returns {{bySection: Record<string, Record<string,string>>, byLabel: Record<string,string>, byDataSpec: Record<string,string>, sections: string[]}}
 */
export function parseSpecTables(html) {
  const bySection = {};
  const byLabel = {};
  const byDataSpec = {};
  const sections = [];

  const tables = String(html).split(/<table\b[^>]*>/i).slice(1);
  for (const chunk of tables) {
    const table = chunk.split(/<\/table>/i)[0];
    const thMatch = table.match(/<th\b[^>]*>([\s\S]*?)<\/th>/i);
    const section = thMatch ? clean(thMatch[1]) : "";
    if (section && !sections.includes(section)) sections.push(section);
    if (section && !bySection[section]) bySection[section] = {};

    for (const rowMatch of table.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)) {
      const row = rowMatch[1];
      const cells = [];
      for (const cellMatch of row.matchAll(/<td\b([^>]*)>([\s\S]*?)<\/td>/gi)) {
        cells.push({ attrs: cellMatch[1] || "", value: clean(cellMatch[2]) });
      }
      if (cells.length < 2) continue;

      const labelCell = cells.find((cell) => /class\s*=\s*"[^"]*\bttl\b/i.test(cell.attrs));
      const valueCell = cells.find((cell) => /class\s*=\s*"[^"]*\bnfo\b/i.test(cell.attrs)) ||
        cells.find((cell) => /data-spec\s*=/i.test(cell.attrs));
      if (!valueCell) continue;

      const label = labelCell ? labelCell.value : "";
      const value = valueCell.value;
      const dataSpec = (valueCell.attrs.match(/data-spec\s*=\s*"([^"]+)"/i) || [])[1] || "";

      if (dataSpec && !(dataSpec in byDataSpec)) byDataSpec[dataSpec] = value;
      if (label && label !== "\u00a0" && !(label in byLabel)) byLabel[label] = value;
      if (section && label && label !== "\u00a0") {
        if (!(label in bySection[section])) bySection[section][label] = value;
      }
    }
  }

  return { bySection, byLabel, byDataSpec, sections };
}

/** The `ul.specs-spotlight-features` brief block, keyed by data-spec. */
export function parseBrief(html) {
  const out = {};
  const source = String(html);
  for (const match of source.matchAll(/data-spec="([a-z0-9-]+-hl)"[^>]*>([\s\S]*?)<\/(?:span|div|a|strong)>/gi)) {
    const key = match[1];
    if (out[key]) continue;
    out[key] = clean(match[2]);
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Field extraction                                                    */
/* ------------------------------------------------------------------ */

function pick(sectionMap, section, label) {
  const bucket = sectionMap[section];
  if (!bucket) return "";
  return bucket[label] || "";
}

/** "2025, February 28" / "2025, February" / "2025" -> {iso, precision} */
export function parseReleaseDate(value) {
  const source = clean(value);
  const match = source.match(/(19|20)\d{2}(?:,\s*([A-Za-z]+)(?:\s+(\d{1,2}))?)?/);
  if (!match) return { iso: "", precision: "" };
  const year = match[0].slice(0, 4);
  const monthName = (match[2] || "").toLowerCase();
  const month = MONTHS[monthName] || 0;
  if (!month) return { iso: year, precision: "year" };
  const day = match[3] ? Number(match[3]) : 0;
  if (!day) return { iso: `${year}-${String(month).padStart(2, "0")}`, precision: "month" };
  return { iso: `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`, precision: "day" };
}

/** OS cell -> {android, android_latest, one_ui, skin, os_family} */
export function parseOs(value) {
  const os = clean(value);
  const androidMatch = os.match(/\bAndroid\s+(\d{1,2}(?:\.\d+)?)/i);
  const latestMatch = os.match(/(?:upgradable to|upgradeable to|up to)\s+Android\s+(\d{1,2}(?:\.\d+)?)/i);
  const oneUiMatch = os.match(/\bOne UI\s+(\d+(?:\.\d+)?)/i);
  const skinMatch = os.match(
    /\b(One UI|HyperOS|MIUI|MagicOS|Magic UI|ColorOS|OxygenOS|Realme UI|Funtouch OS|OriginOS|EMUI|Flyme|Nothing OS|MyOS|ZUI|XOS|HiOS)\s*(\d+(?:\.\d+)?)?/i
  );

  let family = "";
  if (/\bAndroid\b/i.test(os)) family = "Android";
  else if (/\bHarmonyOS\b/i.test(os)) family = "HarmonyOS";
  else if (/\bKaiOS\b/i.test(os)) family = "KaiOS";
  else if (/\bEMUI\b/i.test(os)) family = "EMUI";
  else if (os) family = "other";

  return {
    android: androidMatch ? androidMatch[1] : "",
    android_latest: latestMatch ? latestMatch[1] : "",
    one_ui: oneUiMatch ? oneUiMatch[1] : "",
    skin: skinMatch ? clean(skinMatch[0]) : "",
    os_family: family,
  };
}

/** "Qualcomm SM8750-AB Snapdragon 8 Elite (3 nm)" -> "Qualcomm SM8750-AB Snapdragon 8 Elite" */
export function parseSoc(value) {
  return clean(value)
    .replace(/\s*\(\d+\s*nm\)\s*$/i, "")
    .replace(/\s*\(\d+\s*nm\s+[^)]*\)\s*$/i, "")
    .trim();
}

/** "6.78 inches, 111.0 cm2 (~88.0% ...)" -> {display:'6.78"', display_raw} */
export function parseDisplay(value) {
  const raw = clean(value);
  const inches = raw.match(/(\d+(?:\.\d+)?)\s*(?:inches|inch|"|''|\u2033)/i);
  return { display: inches ? `${inches[1]}"` : "", display_raw: raw };
}

/** "1080 x 2400 pixels, 20:9 ratio (~388 ppi)" -> "1080x2400" */
export function parseResolution(value) {
  const raw = clean(value);
  const match = raw.match(/(\d{3,4})\s*[x\u00d7]\s*(\d{3,4})/i);
  return { resolution: match ? `${match[1]}x${match[2]}` : "", resolution_raw: raw };
}

/** Battery cell -> "5500 mAh" (keeps "Li-Po" prefix when present). */
export function parseBattery(value) {
  const raw = clean(value);
  const match = raw.match(/(?:Li-Po|Li-Ion|Li-Polymer)?\s*([\d,]+)\s*mAh/i);
  if (!match) return { battery: "", battery_raw: raw };
  const prefix = /^Li-(?:Po|Ion|Polymer)/i.test(raw) ? raw.match(/^Li-(?:Po|Ion|Polymer)/i)[0] + " " : "";
  return { battery: `${prefix}${match[1]} mAh`, battery_raw: raw };
}

/**
 * "256GB 12GB RAM, 512GB 16GB RAM"
 *   -> {ram:'12 GB', ram_options:['12 GB','16 GB'],
 *       storage:'256 GB', storage_options:['256 GB','512 GB']}
 */
export function parseMemory(value) {
  const raw = clean(value);
  const ramOptions = [];
  const storageOptions = [];
  for (const config of raw.split(/,|;/)) {
    const ram = config.match(/(\d+)\s*GB\s*RAM/i);
    if (ram) ramOptions.push(`${ram[1]} GB`);
    const storage = config.match(/(\d+(?:\.\d+)?)\s*(TB|GB)\b(?!\s*RAM)/i);
    if (storage) storageOptions.push(`${storage[1]} ${storage[2].toUpperCase()}`);
  }
  const unique = (list) => [...new Set(list)];
  const rams = unique(ramOptions);
  const storages = unique(storageOptions);
  return {
    internal: raw,
    ram: rams[0] || "",
    ram_options: rams,
    storage: storages[0] || "",
    storage_options: storages,
  };
}

/** "AI2501, AI2501H, I2501C" -> ['AI2501','AI2501H','I2501C'] */
export function parseModels(value) {
  const out = [];
  // Commas separate models. A slash does not: "SM-S928B/DS" is one model.
  for (const raw of clean(value).split(/,|;/)) {
    const model = raw.trim();
    if (!model) continue;
    if (/^(n\/?a|none)$/i.test(model)) continue;
    if (!/^[A-Za-z0-9][A-Za-z0-9./_-]*$/.test(model)) continue;
    if (model.length < 2 || model.length > 40) continue;
    if (!out.includes(model)) out.push(model);
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Page                                                               */
/* ------------------------------------------------------------------ */

export function parseDevicePage(html, url = "") {
  const tables = parseSpecTables(html);
  const brief = parseBrief(html);
  const { bySection, byLabel, byDataSpec } = tables;

  const title =
    clean((String(html).match(/<h1[^>]*data-spec="modelname"[^>]*>([\s\S]*?)<\/h1>/i) || [])[1] || "") ||
    clean((String(html).match(/<title>([^<]+)<\/title>/i) || [])[1] || "").replace(
      /\s*-\s*Full phone specifications.*$/i,
      ""
    );

  const os = byDataSpec.os || pick(bySection, "Platform", "OS");
  const chipset = byDataSpec.chipset || pick(bySection, "Platform", "Chipset");
  const modelsRaw = byDataSpec.models || pick(bySection, "Misc", "Models");
  const internal = byDataSpec.internalmemory || pick(bySection, "Memory", "Internal");
  // Battery "Type" must be read from the Battery section only. Reading the
  // first "Type" cell on the page is what put display text in the battery field.
  const batteryRaw =
    byDataSpec.batdescription1 || pick(bySection, "Battery", "Type") || brief["batsize-hl"] || "";
  const displayRaw = byDataSpec.displaysize || pick(bySection, "Display", "Size") || brief["displaysize-hl"] || "";
  const resolutionRaw =
    byDataSpec.displayresolution || pick(bySection, "Display", "Resolution") || brief["displayres-hl"] || "";

  const status = byDataSpec.status || pick(bySection, "Launch", "Status");
  const announcedRaw = byDataSpec.year || pick(bySection, "Launch", "Announced");

  const releasedMatch = status.match(/Released\s+([\s\S]+)$/i);
  const expectedMatch = status.match(/(?:Exp\.\s*release|Expected release)\s+([\s\S]+)$/i);
  const releasedSource = releasedMatch ? releasedMatch[1] : expectedMatch ? expectedMatch[1] : brief["released-hl"];
  const released = parseReleaseDate(releasedSource);
  const announced = parseReleaseDate(announcedRaw);

  const osParts = parseOs(os);
  const display = parseDisplay(displayRaw);
  const resolution = parseResolution(resolutionRaw);
  const battery = parseBattery(batteryRaw);
  const memory = parseMemory(internal);
  const soc = parseSoc(chipset);

  const summaryFields = {
    released: brief["released-hl"] || "",
    body: brief["body-hl"] || "",
    os: brief["os-hl"] || "",
    storage: brief["storage-hl"] || "",
    display: brief["displaysize-hl"] || "",
    resolution: brief["displayres-hl"] || "",
    ram: brief["ramsize-hl"] || "",
    chipset: brief["chipset-hl"] || "",
    battery: brief["batsize-hl"] || "",
    charging: brief["battype-hl"] || "",
  };

  const summary = [
    summaryFields.released,
    summaryFields.os,
    summaryFields.display ? `${summaryFields.display} ${summaryFields.resolution}`.trim() : "",
    summaryFields.chipset,
    summaryFields.battery ? `${summaryFields.battery} mAh` : "",
  ]
    .filter(Boolean)
    .join(" | ");

  return {
    gsmarena_url: url,
    gsmarena_title: title,

    // Summary / brief
    summary,
    summary_fields: summaryFields,

    // Launch
    released: released.iso ? formatGsmaDate(released.iso) : "",
    released_iso: released.iso,
    released_precision: released.precision,
    announced: announced.iso,
    announced_iso: announced.iso,
    status: clean(status),

    // Software
    os: clean(os),
    os_family: osParts.os_family,
    android: osParts.android,
    android_latest: osParts.android_latest,
    one_ui: osParts.one_ui,
    skin: osParts.skin,

    // Hardware
    soc,
    soc_raw: clean(chipset),
    cpu: byDataSpec.cpu || pick(bySection, "Platform", "CPU"),
    gpu: byDataSpec.gpu || pick(bySection, "Platform", "GPU"),
    models: parseModels(modelsRaw),
    battery: battery.battery,
    battery_raw: battery.battery_raw,
    display: display.display,
    display_raw: display.display_raw,
    display_type: byDataSpec.displaytype || pick(bySection, "Display", "Type"),
    resolution: resolution.resolution,
    resolution_raw: resolution.resolution_raw,
    internal: memory.internal,
    ram: memory.ram,
    ram_options: memory.ram_options,
    storage: memory.storage,
    storage_options: memory.storage_options,
    dimensions: byDataSpec.dimensions || pick(bySection, "Body", "Dimensions"),
    weight: byDataSpec.weight || pick(bySection, "Body", "Weight"),
    sections: tables.sections,
  };
}

/** ISO -> GSMArena's "2025, February 28" so older merge helpers keep precision. */
export function formatGsmaDate(iso) {
  const match = String(iso).match(/^(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?$/);
  if (!match) return "";
  const [, year, month, day] = match;
  if (!month) return year;
  const name = Object.keys(MONTHS).find((key) => MONTHS[key] === Number(month));
  const label = name ? name[0].toUpperCase() + name.slice(1) : month;
  return day ? `${year}, ${label} ${Number(day)}` : `${year}, ${label}`;
}

/* ------------------------------------------------------------------ */
/* Matching                                                           */
/* ------------------------------------------------------------------ */

const BRAND_WORDS =
  /\b(samsung|galaxy|google|pixel|oneplus|motorola|moto|xiaomi|redmi|poco|huawei|honor|oppo|vivo|realme|tecno|sony|asus|nokia|meizu|nothing|hmd|infinix|itel|black shark|cmf|iqoo)\b/g;

/** Variant selectors: a page that has one the device lacks is a different model. */
const VARIANT_MARKERS = new Set([
  "pro",
  "max",
  "ultra",
  "plus",
  "mini",
  "lite",
  "fe",
  "se",
  "neo",
  "prime",
  "fold",
  "flip",
  "xl",
  "note",
  "power",
  "turbo",
  "ace",
  "air",
  "play",
]);

/** Words that carry no model identity and appear inconsistently on GSMArena. */
const STOPWORDS = new Set(["phone", "smartphone", "mobile", "the"]);

/** Tokenising 15k sitemap titles once per device is the hot path; memoise it. */
const tokenCache = new Map();

/** Model/bit/firmware parentheticals must not become match tokens. */
export function stripQualifiers(title) {
  return clean(title).replace(/\s*\(([^)]*)\)/g, (match, inner) => {
    const value = clean(inner);
    if (/\b(?:SM|XT|model|bit|firmware|variant|build|region|csc)\b/i.test(value)) return "";
    if (/^[A-Z]{1,4}[- ]?[A-Z0-9]{3,}(?:[/,][A-Z0-9-]+)*$/i.test(value)) return "";
    return match;
  });
}

/**
 * Normalize a title into match tokens.
 * Letters and digits are split so "s24" and "s 24" and "magic6" and "magic 6"
 * compare equal; brand words are removed because the brand is already a hard
 * filter.
 */
export function titleTokens(title) {
  const key = String(title == null ? "" : title);
  const cached = tokenCache.get(key);
  if (cached) return cached;

  const normalized = stripQualifiers(key)
    .toLowerCase()
    .replace(/\+/g, " plus ")
    // Connectivity must be removed BEFORE the letter/digit split, otherwise
    // "A34 5G" becomes {a,34,5,g} and the numeric gate demands a "5" that the
    // GSMArena title ("samsung galaxy a34") does not have.
    .replace(/\b(5g|4g|3g|2g|lte)\b/g, " ")
    .replace(BRAND_WORDS, " ")
    .replace(/([a-z])(\d)/g, "$1 $2")
    .replace(/(\d)([a-z])/g, "$1 $2")
    .replace(/[^a-z0-9]+/g, " ");
  const tokens = new Set();
  for (const token of normalized.split(" ")) {
    if (!token || STOPWORDS.has(token)) continue;
    tokens.add(/^\d+$/.test(token) ? String(Number(token)) : token);
  }
  tokenCache.set(key, tokens);
  return tokens;
}

export function numericTokens(title) {
  const out = new Set();
  for (const token of titleTokens(title)) if (/^\d+$/.test(token)) out.add(token);
  return out;
}

export function markerTokens(title) {
  const out = new Set();
  for (const token of titleTokens(title)) if (VARIANT_MARKERS.has(token)) out.add(token);
  return out;
}

/** Jaccard on tokens, penalised for variant markers present on only one side. */
export function titleScore(a, b) {
  const A = titleTokens(a);
  const B = titleTokens(b);
  if (!A.size || !B.size) return 0;
  let intersection = 0;
  for (const token of A) if (B.has(token)) intersection++;
  let score = intersection / (A.size + B.size - intersection);

  const am = markerTokens(a);
  const bm = markerTokens(b);
  let mismatch = 0;
  for (const token of am) if (!bm.has(token)) mismatch++;
  for (const token of bm) if (!am.has(token)) mismatch++;
  if (mismatch) score *= Math.pow(0.45, mismatch);

  // GSMArena is inconsistent about "5G" in titles, so connectivity is not a
  // hard gate, only a tie-breaker between the 4G and 5G page of the same model.
  if (hasConnectivity(a) !== hasConnectivity(b)) score *= 0.85;

  return score;
}

export function hasConnectivity(title) {
  return /\b5g\b/i.test(String(title || ""));
}

/** Every number in the wiki title must exist in the page title (Pixel 10 != Pixel 9). */
export function numbersCompatible(deviceTitle, pageTitle) {
  const want = numericTokens(deviceTitle);
  const have = numericTokens(pageTitle);
  if (!want.size) return true;
  for (const number of want) if (!have.has(number)) return false;
  return true;
}

export function yearOf(value) {
  const match = String(value || "").match(/\b(19|20)\d{2}\b/);
  return match ? Number(match[0]) : null;
}

/* ------------------------------------------------------------------ */
/* Sitemap                                                            */
/* ------------------------------------------------------------------ */

export const BRAND_PREFIXES = {
  Asus: ["asus_"],
  Google: ["google_"],
  Honor: ["honor_"],
  Huawei: ["huawei_", "honor_"],
  Meizu: ["meizu_"],
  Motorola: ["motorola_", "moto_"],
  Nokia: ["nokia_", "hmd_"],
  Nothing: ["nothing_", "cmf_"],
  Oneplus: ["oneplus_"],
  Oppo: ["oppo_", "oneplus_"],
  Realme: ["realme_"],
  Samsung: ["samsung_"],
  Sony: ["sony_"],
  Tecno: ["tecno_"],
  Vivo: ["vivo_", "iqoo_"],
  Xiaomi: ["xiaomi_", "redmi_", "poco_", "black_shark_"],
};

const DEVICE_URL_RE = /^https:\/\/www\.gsmarena\.com\/([a-z0-9_()+\-]+)-(\d+)\.php$/i;

/** Parse the GSMArena sitemap into device-page records (index pages excluded). */
export function loadSitemap(xml) {
  const urls = [];
  for (const match of String(xml).matchAll(/<loc>([^<]+)<\/loc>/g)) {
    const url = match[1].trim();
    const parsed = url.match(DEVICE_URL_RE);
    if (!parsed) continue;
    const slug = parsed[1];
    if (/-(pictures|review|compare|news|opinions|related|price)$/i.test(slug)) continue;
    urls.push({
      url,
      id: Number(parsed[2]),
      slug,
      title: slug.replace(/_/g, " ").replace(/\s+/g, " ").trim(),
    });
  }
  return urls;
}

export function brandMatches(url, brand) {
  const filename = String(url).split("/").pop().toLowerCase();
  const prefixes = BRAND_PREFIXES[brand] || [String(brand || "").toLowerCase() + "_"];
  return prefixes.some((prefix) => filename.startsWith(prefix));
}

/**
 * Pick the best sitemap candidate for a wiki device.
 * @returns {{candidate, score, reason}|null} reason is set when the best candidate was gated out
 */
export function findBestCandidate(device, candidates, options = {}) {
  const minScore = options.minScore ?? 0.75;
  const yearTolerance = options.yearTolerance ?? 1;
  const deviceYear = yearOf(device.released);

  let best = null;
  for (const candidate of candidates) {
    const score = titleScore(device.title, candidate.title);
    if (!best || score > best.score) best = { candidate, score };
  }
  if (!best) return { candidate: null, score: 0, reason: "no_candidate" };

  const pageTitle = best.candidate.title;
  if (!numbersCompatible(device.title, pageTitle)) {
    return { candidate: best.candidate, score: best.score, reason: "model-number mismatch" };
  }
  if (best.score < minScore) {
    return { candidate: best.candidate, score: best.score, reason: "low title score" };
  }
  return { candidate: best.candidate, score: best.score, reason: "" };
}
