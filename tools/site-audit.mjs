#!/usr/bin/env node
/**
 * Whole-site audit: every page, every link, every interactive control.
 *
 *  1. static  — page shell consistency (CSS version, dock, header, footer, meta,
 *               canonical, h1, lang, viewport) across every .html file
 *  2. links   — crawl every unique internal href/src and record non-2xx
 *  3. runtime — load each page, capture console errors + failed requests
 *  4. interact— click/keyboard-test the real controls (dock, tabs, search,
 *               filters, details, copy buttons, forms) and verify the outcome
 *
 * Usage: node tools/site-audit.mjs [--base URL] [--phase static|links|runtime|interact|all]
 */
import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

// The CSS cache-busting token every page must agree on: the most common one
// across the built pages. deploy.sh writes hex hashes, not decimal versions.
const EXPECTED_CSS = (() => {
  const counts = new Map();
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.name.endsWith(".html")) {
        const m = fs.readFileSync(full, "utf8").match(/style\.css\?v=([A-Za-z0-9]+)/);
        if (m) counts.set(m[1], (counts.get(m[1]) || 0) + 1);
      }
    }
  };
  walk(path.join(ROOT, "public"));
  return [...counts.entries()].sort((a, b) => b[1] - a[1] || b[0].localeCompare(a[0]))[0]?.[0] || "121";
})();
const PUB = path.join(ROOT, "public");
const outArg = (...n) => { const i = process.argv.indexOf(n[0]); return i > -1 ? process.argv[i + 1] : null; };
const BASE = outArg("--base") || "http://127.0.0.1:8099";
const PHASE = outArg("--phase") || "all";
const OUT = path.join(ROOT, "tools", "audit-out");
fs.mkdirSync(OUT, { recursive: true });

const findings = [];
const walkJs = (dir) => {
  let out = "";
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out += walkJs(full);
    else if (entry.name.endsWith(".js")) out += fs.readFileSync(full, "utf8") + "\n";
  }
  return out;
};
const SITE_JS = walkJs(PUB);
const note = (sev, area, page, detail, evidence) => findings.push({ sev, area, page, detail, evidence });

/* ------------------------------------------------------------- page inventory */
function htmlFiles(dir = PUB, acc = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) htmlFiles(p, acc);
    else if (e.name.endsWith(".html")) acc.push(p);
  }
  return acc;
}
const files = htmlFiles().sort();
const urlOf = (f) => {
  const rel = "/" + path.relative(PUB, f).replace(/\\/g, "/");
  return rel.endsWith("/index.html") ? rel.slice(0, -"index.html".length) : rel;
};

/* ------------------------------------------------------------------- 1. static */
const CSS_RE = /assets\/style\.css\?v=([A-Za-z0-9]+)/;

if (PHASE === "static" || PHASE === "all") {
  const cssVersions = new Map();
  const shells = new Map();
  for (const f of files) {
    const html = fs.readFileSync(f, "utf8");
    const u = urlOf(f);
    const m = html.match(CSS_RE);
    const v = m ? m[1] : "MISSING";
    cssVersions.set(v, (cssVersions.get(v) || 0) + 1);
    // Derive the expected token from the site instead of hard-coding it: the
    // pages move together (currently 121) and a stale constant flags every page.
    if (v !== EXPECTED_CSS) note("high", "css-version", u, `style.css?v=${v}`, m ? m[0] : "no stylesheet link");

    const has = (re) => re.test(html);
    const checks = {
      dock: /<nav class="dock"/,
      header: /<header class="topbar"/,
      footer: /<footer class="footer"/,
      viewport: /<meta name="viewport" content="width=device-width, initial-scale=1">/,
      lang: /<html[^>]+lang="en"/,
      description: /<meta name="description" content="[^"]{20,}"/,
      canonical: /<link rel="canonical"/,
      title: /<title>[^<]{10,}<\/title>/,
      main: /<main[\s>]/,
      mainPage: /<main class="page[^"]*"/,
      skipOrMain: /id="main-content"|skip-link/,
      favicon: /<link rel="icon"/,
    };
    for (const [k, re] of Object.entries(checks)) if (!has(re)) note("medium", "shell", u, `missing ${k}`);

    // h1 count (exactly one per page)
    const h1s = (html.match(/<h1[\s>]/g) || []).length;
    if (h1s !== 1) note("medium", "headings", u, `${h1s} <h1> elements`);

    // headings jump (h2 → h4 etc.) using document order
    const order = [...html.matchAll(/<h([1-6])[\s>]/g)].map((x) => +x[1]);
    for (let i = 1; i < order.length; i++) {
      if (order[i] - order[i - 1] > 1) { note("low", "headings", u, `h${order[i - 1]} → h${order[i]}`); break; }
    }

    // images without alt / without lazy loading
    for (const img of html.matchAll(/<img\b[^>]*>/g)) {
      const t = img[0];
      if (!/\balt=/.test(t)) note("high", "a11y", u, "img without alt", t.slice(0, 90));
      if (!/loading=/.test(t)) note("low", "perf", u, "img without loading attribute", t.slice(0, 90));
      if (!/width=|style=/.test(t)) note("low", "cls", u, "img without width/height", t.slice(0, 90));
    }

    // duplicate ids
    const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map((x) => x[1]);
    const dup = ids.filter((id, i) => ids.indexOf(id) !== i);
    if (dup.length) note("medium", "markup", u, `duplicate ids: ${[...new Set(dup)].slice(0, 5).join(", ")}`);

    // shell fingerprint: dock+header+footer block hash, to spot one-off pages
    const shellPart = (html.match(/<nav class="dock"[\s\S]*?<\/nav>/) || [""])[0]
      .replace(/href="[^"]*"/g, "").replace(/\s+/g, " ");
    shells.set(shellPart.slice(0, 200), (shells.get(shellPart.slice(0, 200)) || 0) + 1);
  }
  console.log("css versions:", Object.fromEntries(cssVersions));
  const shellVariants = [...shells.entries()].sort((a, b) => b[1] - a[1]);
  console.log("dock shell variants:", shellVariants.length, "| most common:", shellVariants[0]?.[1], "pages");
  if (shellVariants.length > 2) note("medium", "shell", "(site)", `${shellVariants.length} distinct dock markups`);
}

/* -------------------------------------------------------------------- 2. links */
if (PHASE === "links" || PHASE === "all") {
  const targets = new Map(); // url -> [pages]
  const assets = new Map();  // url -> [pages] (non-navigable files: apk/deb/zip/pdf/log)
  const FILE_RE = /\.(apk|deb|zip|pdf|log|png|jpe?g|svg|webp|exe|json|xml|txt|webmanifest|css|js|bin|ubpack|melf|gz|tar)(?:[?#]|$)/i;
  const isFile = (raw) => FILE_RE.test(raw) || /(?:^|\/)SHA256SUMS(?:[?#]|$)/i.test(raw);
  for (const f of files) {
    const html = fs.readFileSync(f, "utf8");
    const u = urlOf(f);
    const add = (map, raw) => {
      if (!raw || raw.startsWith("data:") || raw.startsWith("#") || raw.startsWith("mailto:") || raw.startsWith("javascript:")) return;
      if (/^https?:\/\//.test(raw) && !raw.includes("getyahrootback.com")) return;
      let abs;
      try { abs = new URL(raw, BASE + u).toString(); } catch { return; }
      const p = abs.replace(BASE, "") || "/";
      if (!map.has(p)) map.set(p, []);
      if (map.get(p).length < 3) map.get(p).push(u);
    };
    // only real anchors are navigable; <link>/og:url are metadata, not buttons
    for (const m of html.matchAll(/<a\b[^>]*?href="([^"]+)"/g)) add(isFile(m[1]) ? assets : targets, m[1]);
    for (const m of html.matchAll(/<(?:script|img)\b[^>]*?src="([^"]+)"/g)) add(isFile(m[1]) ? assets : targets, m[1]);
  }
  console.log("unique internal targets:", targets.size, "| file downloads:", assets.size);
  const browser = await chromium.launch({ args: ["--no-sandbox"], ...(process.env.PLAYWRIGHT_CHROME ? { executablePath: process.env.PLAYWRIGHT_CHROME } : {}) });
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  const bad = [];
  for (const [p, from] of targets) {
    try {
      const r = await page.goto(BASE + p, { waitUntil: "domcontentloaded", timeout: 15000 });
      const st = r ? r.status() : 0;
      if (st >= 400) { bad.push([st, p, from[0]]); note("high", "link", from[0], `→ ${p} returns ${st}`); }
    } catch (e) {
      bad.push(["ERR", p, from[0]]); note("high", "link", from[0], `→ ${p} failed: ${String(e).slice(0, 60)}`);
    }
  }
  // downloads/assets: HEAD request, never navigate (navigation would start a download)
  for (const [p, from] of assets) {
    try {
      const r = await ctx.request.get(BASE + p, { timeout: 15000 });
      if (r.status() >= 400) { bad.push([r.status(), p, from[0]]); note("high", "asset", from[0], `→ ${p} returns ${r.status()}`); }
    } catch (e) {
      bad.push(["ERR", p, from[0]]); note("high", "asset", from[0], `→ ${p} failed`);
    }
  }
  console.log("broken internal targets:", bad.length);
  bad.slice(0, 30).forEach((b) => console.log("  ", b.join("  ")));
  await browser.close();
}

/* ------------------------------------------------------------------ 3. runtime */
if (PHASE === "runtime" || PHASE === "all") {
  const browser = await chromium.launch({ args: ["--no-sandbox"], ...(process.env.PLAYWRIGHT_CHROME ? { executablePath: process.env.PLAYWRIGHT_CHROME } : {}) });
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  let bad = 0;
  for (const f of files) {
    const u = urlOf(f);
    const page = await ctx.newPage();
    const errs = [];
    page.on("console", (m) => { if (m.type() === "error") errs.push("console: " + m.text().slice(0, 120)); });
    page.on("pageerror", (e) => errs.push("js: " + e.message.slice(0, 120)));
    page.on("response", (r) => { if (r.status() >= 400 && !r.url().endsWith("/__counter__")) errs.push(r.status() + " " + r.url().slice(-60)); });
    try {
      await page.goto(BASE + u, { waitUntil: "load", timeout: 20000 });
      await page.waitForTimeout(120);
      await page.evaluate((js) => { window.__siteJs = js; }, SITE_JS);
    } catch (e) { errs.push("nav: " + String(e).slice(0, 80)); }
    // dead controls: anchors with no href, or buttons that are neither in a form,
    // nor hooked by an id/class that appears in site.js (JS-injected buttons)
    const dead = await page.evaluate(() => {
      const js = window.__siteJs || "";
      const out = [];
      const wired = (el) => {
        const keys = [];
        if (el.id) keys.push(el.id);
        for (const c of el.classList) { keys.push(c); keys.push("." + c); }
        for (const a of el.attributes) {
          if (a.name.startsWith("data-")) { keys.push(a.name); keys.push(a.name + "=" + a.value); }
        }
        return keys.some((k) => js.includes(k));
      };
      for (const a of document.querySelectorAll("a")) {
        if (!a.getAttribute("href") && !a.getAttribute("role")) out.push("a:" + a.textContent.trim().slice(0, 30));
      }
      for (const b of document.querySelectorAll("button")) {
        if (b.closest("form") || wired(b)) continue;
        out.push("button:" + b.textContent.trim().slice(0, 30));
      }
      return out;
    });
    if (dead.length) note("medium", "dead-control", u, `${dead.length} control(s) with no href/handler`, dead.slice(0, 4).join(" | "));
    if (errs.length) { bad++; errs.slice(0, 3).forEach((e) => note("high", "runtime", u, e)); }
    await page.close();
  }
  console.log("pages with runtime errors:", bad, "/", files.length);
  await browser.close();
}

/* --------------------------------------------------------------- 4. interact */
if (PHASE === "interact" || PHASE === "all") {
  const browser = await chromium.launch({ args: ["--no-sandbox"], ...(process.env.PLAYWRIGHT_CHROME ? { executablePath: process.env.PLAYWRIGHT_CHROME } : {}) });
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, permissions: ["clipboard-read", "clipboard-write"] });
  const page = await ctx.newPage();
  const ok = (name, cond, ev) => {
    if (!cond) note("high", "interaction", "(click-test)", name, ev);
    console.log((cond ? "PASS " : "FAIL ") + name + (ev ? "  — " + ev : ""));
  };

  // --- dock navigation: every dock item must land on its own page
  await page.goto(BASE + "/", { waitUntil: "load" });
  // Parent rows with data-submenu are toggles, not destinations: their click opens
  // the panel. Test them separately via a child link, not as a page navigation.
  const dockTargets = await page.$$eval(".dock a", (as) => as.filter((a) => a.dataset.dock && !a.hasAttribute("data-submenu") && !a.closest(".dock-sub")).map((a) => [a.dataset.dock, a.href]));
  for (const [name, href] of dockTargets) {
    await page.goto(BASE + "/", { waitUntil: "load" });
    await page.click(`.dock a[data-dock="${name}"]`);
    await page.waitForLoadState("domcontentloaded");
    const landed = page.url();
    const exp = href.split("#")[0];
    ok(`dock → ${name}`, landed.replace(/\/$/, "") === exp.replace(/\/$/, ""), `${landed} vs ${exp}`);
  }

  // --- submenu rows: parent click opens the panel, child click navigates
  const submenus = await page.$$eval(".dock a[data-submenu]", (as) => as.map((a) => [a.dataset.submenu, a.getAttribute("aria-controls")]));
  for (const [key, panelId] of submenus) {
    await page.goto(BASE + "/", { waitUntil: "load" });
    const parent = page.locator(`.dock a[data-submenu="${key}"]`);
    await parent.click();
    const panel = page.locator(`#${panelId}`);
    const opened = await panel.isVisible();
    ok(`submenu ${key} opens`, opened);
    if (!opened) continue;
    const child = panel.locator("a").first();
    const exp = new URL(await child.getAttribute("href"), BASE).href.split("#")[0];
    await child.click();
    await page.waitForLoadState("domcontentloaded");
    ok(`submenu ${key} child navigates`, page.url().split("#")[0].replace(/\/$/, "") === exp.replace(/\/$/, ""), `${page.url()} vs ${exp}`);
  }

  // --- brand tabs on /devices/: click each, verify panel visibility + aria
  await page.goto(BASE + "/devices/", { waitUntil: "load" });
  const tabs = await page.$$eval(".brand-tab", (b) => b.filter((x) => x.dataset.brand).map((x) => x.dataset.brand));
  let tabFails = 0;
  for (const b of tabs) {
    await page.click(`.brand-tab[data-brand="${b}"]`);
    const st = await page.evaluate((brand) => {
      const panel = document.querySelector(`#panel-${brand}`);
      const tab = document.querySelector(`.brand-tab[data-brand="${brand}"]`);
      const others = [...document.querySelectorAll(".brand-panel")].filter((p) => p.id !== "panel-" + brand);
      return {
        visible: !!panel && !panel.hidden && panel.getBoundingClientRect().height > 0,
        aria: tab.getAttribute("aria-selected") === "true",
        othersHidden: others.every((p) => p.hidden),
      };
    }, b);
    if (!(st.visible && st.aria && st.othersHidden)) { tabFails++; ok(`tab ${b}`, false, JSON.stringify(st)); }
  }
  ok(`brand tabs (${tabs.length})`, tabFails === 0, tabFails + " failed");

  // --- keyboard: arrow keys move between tabs
  await page.focus(".brand-tab.active");
  await page.keyboard.press("ArrowRight");
  const kb = await page.evaluate(() => document.activeElement?.dataset?.brand);
  ok("tab keyboard nav", !!kb, String(kb));

  // --- "recently checked" filter hides unverified cards
  const filter = await page.evaluate(async () => {
    const cb = document.querySelector("#verifiedOnly");
    if (!cb) return { skip: true };
    const before = [...document.querySelectorAll(".track")].filter((c) => c.getBoundingClientRect().height > 0).length;
    cb.click();
    await new Promise((r) => setTimeout(r, 400));
    const after = [...document.querySelectorAll(".track")].filter((c) => c.getBoundingClientRect().height > 0).length;
    cb.click();
    await new Promise((r) => setTimeout(r, 400));
    const reset = [...document.querySelectorAll(".track")].filter((c) => c.getBoundingClientRect().height > 0).length;
    return { before, after, reset };
  });
  if (!filter.skip) ok("device filter toggles", filter.after < filter.before && filter.reset === filter.before, JSON.stringify(filter));

  // --- search: type, verify results appear and a result navigates
  await page.goto(BASE + "/search/", { waitUntil: "load" });
  await page.fill("input#q, .search-form input", "pixel");
  await page.waitForTimeout(700);
  const sres = await page.evaluate(() => [...document.querySelectorAll(".search-result, .result")].filter((e) => e.getBoundingClientRect().height > 0).length);
  ok("search returns results", sres > 0, sres + " results");
  const firstHref = await page.evaluate(() => document.querySelector(".search-result a, .result a")?.getAttribute("href"));
  if (firstHref) {
    await page.click(".search-result a, .result a");
    await page.waitForLoadState("domcontentloaded");
    ok("search result navigates", page.url().includes(firstHref.replace(/^\.\//, "").split("#")[0].slice(0, 20)), page.url());
  }

  // --- Ctrl+K shortcut jumps to search
  await page.goto(BASE + "/about/", { waitUntil: "load" });
  await page.keyboard.press("Control+k");
  try { await page.waitForURL("**/search/**", { timeout: 6000 }); } catch { /* reported below */ }
  ok("Ctrl+K → search", page.url().includes("/search"), page.url());

  // --- details/summary expand everywhere it exists
  await page.goto(BASE + "/devices/submit/", { waitUntil: "load" });
  const det = await page.evaluate(() => {
    const d = document.querySelector("details");
    if (!d) return { skip: true };
    const before = d.open; d.querySelector("summary").click();
    const opened = d.open; const h = d.getBoundingClientRect().height;
    d.querySelector("summary").click();
    return { before, opened, height: Math.round(h) };
  });
  if (!det.skip) ok("details expands", det.opened && !det.before && det.height > 0, JSON.stringify(det));

  // --- hash copy buttons on /downloads/
  await page.goto(BASE + "/downloads/", { waitUntil: "load" });
  const copy = await page.evaluate(async () => {
    const b = document.querySelector(".hash-copy");
    if (!b) return { skip: true };
    b.click();
    await new Promise((r) => setTimeout(r, 150));
    let clip = null;
    try { clip = await navigator.clipboard.readText(); } catch { }
    return { text: b.textContent.trim().slice(0, 24), clip: clip && clip.slice(0, 16), changed: b.textContent.trim().length > 0 };
  });
  // Headless Chromium can resolve writeText while readText stays blocked; the
  // button flipping to "copied" is the observable outcome of the click.
  if (!copy.skip) ok("hash copy writes clipboard", copy.text.includes("copied") || !!copy.clip, JSON.stringify(copy));

  // --- feedback form validation (no write): empty message must be rejected client-side
  await page.goto(BASE + "/about/", { waitUntil: "load" });
  const fb = await page.evaluate(async () => {
    const form = document.querySelector("#feedback-form");
    if (!form) return { skip: true };
    document.querySelector("#fb-message").value = "";
    form.requestSubmit();
    await new Promise((r) => setTimeout(r, 300));
    return { status: document.querySelector("#fb-status").textContent.trim(), sent: !!form.querySelector("[disabled]") };
  });
  if (!fb.skip) ok("feedback rejects empty message", /message/i.test(fb.status || ""), JSON.stringify(fb));

  // --- 404 page + offline page render
  for (const p of ["/404.html", "/offline/"]) {
    const r = await page.goto(BASE + p, { waitUntil: "load" });
    ok(`${p} renders`, !!r && r.status() < 400 && (await page.title()).length > 0, String(r?.status()));
  }

  await browser.close();
}

/* --------------------------------------------------------------------- report */
fs.writeFileSync(path.join(OUT, `audit-${PHASE}-${Date.now()}.json`), JSON.stringify({ files: files.length, findings }, null, 1));
const bySev = findings.reduce((a, f) => ((a[f.sev] = (a[f.sev] || 0) + 1), a), {});
console.log("\nfindings:", findings.length, bySev);
const summary = new Map();
for (const f of findings) {
  const k = `${f.sev} · ${f.area} · ${f.detail}`.replace(/\d+/g, "N").slice(0, 110);
  summary.set(k, (summary.get(k) || 0) + 1);
}
[...summary.entries()].sort((a, b) => b[1] - a[1]).slice(0, 30).forEach(([k, n]) => console.log(String(n).padStart(4), k));
