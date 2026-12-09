#!/usr/bin/env node
/**
 * Device-compatibility audit — measures the rendered result at real device
 * viewports / aspect ratios. No guessing: every verdict comes from the DOM.
 *
 * Usage:
 *   NODE_PATH=~/.npm-global/lib/node_modules node tools/compat-audit.mjs [--base URL] [--mode sweep|deep|both]
 *
 * Outputs JSON to tools/compat-out/ and PNGs to tools/compat-out/shots/.
 */
import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT = path.join(ROOT, "tools", "compat-out");
const SHOTS = path.join(OUT, "shots");

const argBase = process.argv.indexOf("--base");
const BASE = argBase > -1 ? process.argv[argBase + 1] : "http://127.0.0.1:8099";
const argMode = process.argv.indexOf("--mode");
const MODE = argMode > -1 ? process.argv[argMode + 1] : "both";

/* ---------------------------------------------------------------- viewports */
// name, width, height, dpr, note
const VIEWPORTS = [
  ["fold-cover", 280, 653, 3, "Galaxy Fold cover (narrowest real phone)"],
  ["iphone-se1", 320, 568, 2, "iPhone SE 1st gen / WCAG 320 reflow"],
  ["galaxy-s-mini", 360, 640, 3, "common budget Android"],
  ["android-compact", 360, 780, 3, "360x780 (One UI compact)"],
  ["iphone-8", 375, 667, 2, "iPhone 8 / SE2 / SE3"],
  ["iphone-14", 390, 844, 3, "iPhone 13/14/15"],
  ["pixel-9", 412, 915, 2.6, "Pixel 9 / Android large"],
  ["iphone-max", 430, 932, 3, "iPhone 15 Pro Max"],
  ["fold6-cover", 369, 905, 2.625, "SM-F956B cover display"],
  ["fold6-inner", 673, 808, 2.6, "SM-F956B inner display (near-square)"],
  ["fold-landscape", 932, 430, 3, "foldable/phone landscape"],
  ["ipad-mini", 744, 1133, 2, "iPad mini portrait"],
  ["ipad", 768, 1024, 2, "iPad portrait"],
  ["ipad-air", 820, 1180, 2, "iPad Air portrait"],
  ["netbook", 1024, 600, 1, "cheap netbook / split screen"],
  ["ipad-land", 1024, 768, 2, "iPad landscape"],
  ["laptop-720", 1280, 720, 1, "1366 era, browser chrome taken"],
  ["laptop", 1366, 768, 1, "most common laptop"],
  ["macbook", 1440, 900, 2, "MacBook Air"],
  ["fhd-half", 960, 1080, 1, "half of a 1080p screen side by side"],
  ["desktop", 1536, 864, 1, "125% scaled 1080p"],
  ["desktop-fhd", 1920, 1080, 1, "standard desktop"],
  ["desktop-5x4", 1280, 1024, 1, "5:4 monitor"],
  ["uw-fhd", 2560, 1080, 1, "21:9 ultrawide"],
  ["uw-qhd", 3440, 1440, 1, "34in ultrawide"],
  ["qhd", 2560, 1440, 1, "27in QHD"],
  ["uhd", 3840, 2160, 1, "4K monitor"],
  ["ultra-tall", 1080, 2400, 1, "tall phone at CSS px"],
];

// 8 widths that cover every breakpoint in style.css (360, 500, 520, 620, 640,
// 700, 720, 760, 820, 860, 900, 1080) with both sides sampled.
const SWEEP_VP = [
  "iphone-se1",
  "android-compact",
  "iphone-14",
  "fold6-inner",
  "ipad",
  "ipad-land",
  "macbook",
  "uw-fhd",
];

/* ------------------------------------------------------------------- probes */
const PROBE = () => {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const docW = document.documentElement.scrollWidth;
  const docH = document.documentElement.scrollHeight;
  const out = {
    vw,
    vh,
    docW,
    docH,
    overflowX: Math.max(0, docW - document.documentElement.clientWidth),
    scrollableX: false,
    wide: [],
    clipped: [],
    tiny: [],
    smallTap: [],
    brokenImg: [],
    fixedCovers: [],
    zeroSize: [],
    stacked: [],
  };
  const clip = (s, n = 90) => (s || "").replace(/\s+/g, " ").trim().slice(0, n);
  const sel = (el) => {
    let s = el.tagName.toLowerCase();
    if (el.id) s += "#" + el.id;
    if (el.classList.length) s += "." + [...el.classList].slice(0, 3).join(".");
    return s;
  };
  const visible = (el) => {
    const cs = getComputedStyle(el);
    if (cs.display === "none" || cs.visibility === "hidden" || cs.opacity === "0") return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  };
  // ancestor that intentionally scrolls horizontally → not a defect
  const inScroller = (el) => {
    for (let p = el.parentElement; p && p !== document.documentElement; p = p.parentElement) {
      const cs = getComputedStyle(p);
      if (/(auto|scroll)/.test(cs.overflowX) || /(auto|scroll)/.test(cs.overflow)) return true;
    }
    return false;
  };
  out.scrollableX = /(auto|scroll)/.test(getComputedStyle(document.documentElement).overflowX) ||
    /(auto|scroll)/.test(getComputedStyle(document.body).overflowX);

  const all = document.querySelectorAll("body *");
  for (const el of all) {
    if (!visible(el)) continue;
    const cs = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    const tag = el.tagName.toLowerCase();
    if (el.getAttribute("aria-hidden") === "true") continue;

    // screen-reader / off-canvas hiding is intentional: the left:-9999px pattern,
    // the standard .sr-only 1px clip, and clip-path-based hiding.
    const srOnly = (cs.position === "absolute" && (r.left <= -1000 || r.right >= vw + 1000)) ||
      (r.width <= 1 && r.height <= 1) || /(^|\s)sr-only(\s|$)/.test(String(el.className)) ||
      cs.clipPath === "inset(50%)";
    // empty, click-through decoration (glows, backdrops) is not layout overflow
    const decorative = cs.pointerEvents === "none" && !el.textContent.trim();

    // horizontal overflow of the layout
    if (!srOnly && !decorative && (r.right > vw + 1.5 || r.left < -1.5)) {
      const overflow = Math.round(Math.max(r.right - vw, -r.left));
      if (!inScroller(el) && overflow > 1) {
        if (out.wide.length < 12)
          out.wide.push({ el: sel(el), left: Math.round(r.left), right: Math.round(r.right), over: overflow, text: clip(el.textContent) });
      }
    }

    // text visually clipped by a fixed-height / hidden-overflow box
    if (!srOnly && el.children.length === 0 && el.textContent.trim() && cs.overflow !== "visible" && cs.textOverflow !== "ellipsis") {
      if (el.scrollWidth > el.clientWidth + 2 && el.clientWidth > 0 && tag !== "input" && tag !== "textarea") {
        if (out.clipped.length < 10)
          out.clipped.push({ el: sel(el), box: el.clientWidth, content: el.scrollWidth, text: clip(el.textContent, 60) });
      }
    }

    // font too small to read
    if (el.children.length === 0 && el.textContent.trim().length > 3 && !/^(script|style)$/.test(tag)) {
      const fs = parseFloat(cs.fontSize);
      if (fs > 0 && fs < 10 && out.tiny.length < 10)
        out.tiny.push({ el: sel(el), size: +fs.toFixed(1), text: clip(el.textContent, 50) });
    }

    // interactive target size (WCAG 2.2 AA = 24x24, mobile comfort = 44x44)
    // inline links inside prose are exempt from the target-size rule
    if (/^(a|button|summary|input|select|textarea)$/.test(tag) || el.getAttribute("role") === "button") {
      if (tag === "a" && !el.getAttribute("href")) continue;
      if (cs.display === "inline") continue;
      // a checkbox wrapped in its label: the label is the real target
      const lab = tag === "input" ? el.closest("label") : null;
      const lr = lab ? lab.getBoundingClientRect() : null;
      const w = Math.round(lr ? lr.width : r.width), h = Math.round(lr ? lr.height : r.height);
      if ((w < 24 || h < 24) && out.smallTap.length < 14)
        out.smallTap.push({ el: sel(el), w, h, text: clip(el.textContent || el.getAttribute("aria-label") || el.getAttribute("title"), 40) });
    }

    // zero-height decorative/utility element that still occupies layout
    if (r.height === 0 && r.width > 0 && tag !== "br" && cs.display !== "none" && el.children.length === 0) {
      if (out.zeroSize.length < 6) out.zeroSize.push({ el: sel(el), w: Math.round(r.width) });
    }

    // fixed / sticky furniture taller than a third of the screen.
    // The persistent shell (top bar, side rail, its backdrop) is layout, not an
    // overlay, and a closed off-canvas drawer is not covering anything.
    if ((cs.position === "fixed" || cs.position === "sticky") &&
        !el.closest(".topbar, .dock, .dock-backdrop, .skip-link, .cmd") &&
        r.right > 0 && r.left < vw) {
      if (r.height > vh / 3 && out.fixedCovers.length < 8)
        out.fixedCovers.push({ el: sel(el), h: Math.round(r.height), vh, pos: cs.position });
    }
  }

  for (const img of document.images) {
    if (!visible(img)) continue;
    if (img.complete && img.naturalWidth === 0 && out.brokenImg.length < 8)
      out.brokenImg.push({ src: (img.currentSrc || img.src || "").slice(-60), alt: img.alt, w: Math.round(img.getBoundingClientRect().width) });
    const r = img.getBoundingClientRect();
    if (r.width > vw + 1.5 && out.wide.length < 12)
      out.wide.push({ el: "img", left: Math.round(r.left), right: Math.round(r.right), over: Math.round(r.width - vw), text: clip(img.alt || img.src.slice(-40)) });
  }

  // header / main / footer geometry
  const g = (s) => {
    const el = document.querySelector(s);
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { h: Math.round(r.height), w: Math.round(r.width), top: Math.round(r.top) };
  };
  out.geo = { header: g("header.topbar") || g("header"), main: g("main.page") || g("main"), footer: g("footer") };
  const h2 = document.querySelector("main h1, main h2");
  if (h2) {
    const r = h2.getBoundingClientRect();
    out.firstHeading = { size: +parseFloat(getComputedStyle(h2).fontSize).toFixed(1), w: Math.round(r.width), lines: Math.round(r.height / (parseFloat(getComputedStyle(h2).fontSize) * 1.2)) };
  }
  // horizontal nav: is anything pushed off screen?
  const nav = document.querySelector(".nav");
  if (nav) {
    const nr = nav.getBoundingClientRect();
    out.nav = { w: Math.round(nr.width), right: Math.round(nr.right), items: nav.querySelectorAll("a").length, overflows: nr.right > vw + 1 };
  }
  return out;
};

/* ------------------------------------------------------------------- runner */
const problems = { pages: 0, loads: 0, rows: [] };
const add = (row) => problems.rows.push(row);

function score(m) {
  const n =
    (m.overflowX > 1 ? 8 : 0) +
    Math.min(m.wide.length, 4) +
    Math.min(m.clipped.length, 3) +
    Math.min(m.brokenImg.length, 3) +
    Math.min(m.fixedCovers.length, 2) +
    Math.min(m.tiny.length, 2) +
    (m.smallTap.length ? 1 : 0);
  return n;
}

async function run() {
  fs.mkdirSync(SHOTS, { recursive: true });
  const pages = [];
  const walk = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (e.name === "index.html") {
        const rel = "/" + path.relative(path.join(ROOT, "public"), p).replace(/index\.html$/, "").replace(/\\/g, "/");
        pages.push(rel);
      }
    }
  };
  walk(path.join(ROOT, "public"));
  pages.sort();

  const browser = await chromium.launch({ args: ["--disable-dev-shm-usage", "--no-sandbox"], ...(process.env.PLAYWRIGHT_CHROME ? { executablePath: process.env.PLAYWRIGHT_CHROME } : {}) });

  // ---- deep: representative pages across every viewport
  const DEEP_PAGES = [
    "/",
    "/tools/",
    "/downloads/",
    "/devices/",
    "/devices/google--pixel-9-pro/",
    "/root-tips/",
    "/playground/",
    "/search/",
    "/about/",
    "/404.html",
  ];
  const deepPages = DEEP_PAGES.filter((p) => pages.includes(p) || p === "/404.html");

  if (MODE === "deep" || MODE === "both") {
    for (const p of deepPages) {
      for (const [name, width, height, dpr] of VIEWPORTS) {
        const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: dpr, isMobile: width < 700, hasTouch: width < 900 });
        const page = await ctx.newPage();
        const errs = [];
        page.on("console", (m) => { if (m.type() === "error") errs.push(m.text().slice(0, 120)); });
        page.on("pageerror", (e) => errs.push("pageerror: " + e.message.slice(0, 120)));
        page.on("requestfailed", (r) => errs.push("reqfail: " + r.url().slice(-50)));
        page.on("response", (r) => { if (r.status() >= 400) errs.push("http" + r.status() + ": " + r.url().slice(-60)); });
        try {
          const resp = await page.goto(BASE + p, { waitUntil: "load", timeout: 30000 });
          await page.waitForTimeout(120);
          const m = await page.evaluate(PROBE);
          m.status = resp ? resp.status() : 0;
          m.errors = [...new Set(errs)].slice(0, 5);
          add({ mode: "deep", page: p, vp: name, width, height, dpr, score: score(m), m });
          if (["/", "/tools/", "/devices/google--pixel-9-pro/", "/downloads/"].includes(p) && ["iphone-se1", "fold6-inner", "ipad", "macbook", "uw-fhd"].includes(name)) {
            await page.screenshot({ path: path.join(SHOTS, `${p.replace(/\W+/g, "_") || "home"}-${name}.png`), fullPage: false });
          }
        } catch (e) {
          add({ mode: "deep", page: p, vp: name, width, height, dpr, score: 99, error: String(e).slice(0, 200) });
        }
        await ctx.close();
        problems.loads++;
      }
      process.stderr.write(`deep ${p}\n`);
    }
  }

  // ---- sweep: every page at the 8 boundary widths
  if (MODE === "sweep" || MODE === "both") {
    const vps = VIEWPORTS.filter((v) => SWEEP_VP.includes(v[0]));
    for (const [name, width, height, dpr] of vps) {
      const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1, isMobile: width < 700 });
      const page = await ctx.newPage();
      let bad = [];
      page.on("response", (r) => { if (r.status() >= 400) bad.push(r.status() + " " + r.url().slice(-60)); });
      page.on("console", (m) => { if (m.type() === "error") bad.push("console: " + m.text().slice(0, 100)); });
      for (const p of pages) {
        bad = [];
        try {
          const resp = await page.goto(BASE + p, { waitUntil: "domcontentloaded", timeout: 20000 });
          await page.waitForTimeout(40);
          const m = await page.evaluate(PROBE);
          m.status = resp ? resp.status() : 0;
          m.errors = [...new Set(bad)].slice(0, 5);
          const s = score(m) + (m.errors.length ? 2 : 0);
          if (s > 0) add({ mode: "sweep", page: p, vp: name, width, height, dpr, score: s, m });
        } catch (e) {
          add({ mode: "sweep", page: p, vp: name, width, height, dpr, score: 99, error: String(e).slice(0, 160) });
        }
        problems.loads++;
      }
      await ctx.close();
      process.stderr.write(`sweep ${name} done (${pages.length} pages)\n`);
    }
  }

  await browser.close();
  problems.pages = pages.length;
  fs.writeFileSync(path.join(OUT, `compat-${MODE}-${Date.now()}.json`), JSON.stringify(problems, null, 1));
  // console summary
  const byPage = new Map();
  for (const r of problems.rows) {
    const k = r.page;
    const cur = byPage.get(k) || { worst: 0, hits: 0, vps: new Set() };
    cur.worst = Math.max(cur.worst, r.score);
    cur.hits++;
    cur.vps.add(r.vp);
    byPage.set(k, cur);
  }
  const total = { pages: problems.pages, loads: problems.loads, flagged: problems.rows.length, affectedPages: byPage.size };
  console.log(JSON.stringify(total));
  console.log("--- worst pages ---");
  [...byPage.entries()].sort((a, b) => b[1].worst - a[1].worst || b[1].hits - a[1].hits).slice(0, 25)
    .forEach(([p, v]) => console.log(`${v.worst}\t${v.hits}\t${p}\t${[...v.vps].slice(0, 5).join(",")}`));
}

run().catch((e) => { console.error(e); process.exit(1); });
