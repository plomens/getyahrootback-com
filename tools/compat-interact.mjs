/**
 * Interaction + overlap checks the static geometry probe cannot see:
 * fixed dock vs page end, details/summary toggling, search results, long code,
 * focus visibility, and 200% text zoom.
 */
import { chromium } from "playwright";
import fs from "node:fs";
const HOME = process.env.HOME || "/home";

const BASE = process.env.BASE || "http://127.0.0.1:8099";
const OUT = HOME + "/site-deploy/tools/compat-out";
fs.mkdirSync(OUT, { recursive: true });
const report = [];
const log = (k, v) => { report.push({ k, ...v }); console.log(JSON.stringify({ k, ...v })); };

const vps = [
  ["fold-cover", 280, 653],
  ["iphone-se1", 320, 568],
  ["iphone-14", 390, 844],
  ["fold6-inner", 673, 808],
  ["ipad", 768, 1024],
  ["macbook", 1440, 900],
];

const browser = await chromium.launch({ args: ["--no-sandbox"] });
for (const [name, width, height] of vps) {
  const ctx = await browser.newContext({ viewport: { width, height }, isMobile: width < 700, hasTouch: width < 900 });
  const page = await ctx.newPage();

  // 1) fixed dock must not cover the end of the document
  await page.goto(BASE + "/", { waitUntil: "load" });
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await page.waitForTimeout(250);
  const overlap = await page.evaluate(() => {
    const dock = document.querySelector(".dock");
    const last = [...document.body.querySelectorAll("*")].filter((e) => {
      const r = e.getBoundingClientRect();
      const cs = getComputedStyle(e);
      return r.height > 0 && cs.position !== "fixed" && e.textContent.trim().length > 2 && !e.querySelector("footer");
    }).pop();
    const f = document.querySelector("footer");
    const d = dock.getBoundingClientRect();
    const fr = f.getBoundingClientRect();
    return {
      dockTop: Math.round(d.top),
      footerBottom: Math.round(fr.bottom),
      footerCovered: fr.bottom > d.top + 1,
      bodyPadBottom: getComputedStyle(document.body).paddingBottom,
      scrollY: Math.round(window.scrollY),
      docH: document.documentElement.scrollHeight,
    };
  });
  log("dock-vs-footer", { vp: name, ...overlap });

  // 2) details/summary toggle + measured hit height
  await page.goto(BASE + "/devices/submit/", { waitUntil: "load" });
  const det = await page.evaluate(() => {
    const s = document.querySelector("details summary");
    if (!s) return null;
    const r = s.getBoundingClientRect();
    const cs = getComputedStyle(s);
    const d = s.closest("details");
    const before = d.open;
    s.click();
    const opened = d.open;
    s.click();
    return { h: Math.round(r.height), w: Math.round(r.width), font: cs.fontSize, toggles: before === false && opened === true, closed: d.open === false };
  });
  log("details-summary", { vp: name, ...det });

  // 3) bare <pre> must scroll, not clip
  const pre = await page.evaluate(() => {
    const p = document.querySelector("pre");
    if (!p) return null;
    const cs = getComputedStyle(p);
    return {
      client: p.clientWidth,
      scroll: p.scrollWidth,
      overflowX: cs.overflowX,
      clips: p.scrollWidth > p.clientWidth + 1 && !/(auto|scroll)/.test(cs.overflowX),
      sample: p.textContent.trim().split("\n")[1] || "",
    };
  });
  log("pre-code", { vp: name, ...pre });

  // 4) search: type a query, verify results render in viewport
  await page.goto(BASE + "/search/", { waitUntil: "load" });
  const search = await page.evaluate(async () => {
    const input = document.querySelector("input[type=search], input#q, .search-form input");
    if (!input) return { noInput: true };
    input.value = "fold";
    input.dispatchEvent(new Event("input", { bubbles: true }));
    await new Promise((r) => setTimeout(r, 700));
    const items = [...document.querySelectorAll(".search-result, .result, li")].filter((e) => e.getBoundingClientRect().height > 0);
    const wide = items.filter((e) => e.getBoundingClientRect().right > window.innerWidth + 1).length;
    return { inputW: Math.round(input.getBoundingClientRect().width), results: items.length, overflowing: wide };
  });
  log("search", { vp: name, ...search });

  // 5) 200% text zoom (user font-size preference) via CDP font scale
  const cdp = await page.context().newCDPSession(page);
  await page.goto(BASE + "/", { waitUntil: "load" });
  let zoom = null;
  try {
    await cdp.send("Page.setFontSizes", { fontSizes: { standard: 32, fixed: 26 } });
    await page.waitForTimeout(300);
    zoom = await page.evaluate(() => ({
      hOverflow: Math.max(0, document.documentElement.scrollWidth - document.documentElement.clientWidth),
      h1: getComputedStyle(document.querySelector("h1")).fontSize,
      body: getComputedStyle(document.body).fontSize,
    }));
  } catch (e) { zoom = { unsupported: String(e).slice(0, 60) }; }
  log("text-zoom-200", { vp: name, ...zoom });

  // 6) focus visibility on the dock (keyboard users)
  await page.goto(BASE + "/", { waitUntil: "load" });
  const focus = await page.evaluate(() => {
    const a = document.querySelector('.dock a');
    a.focus();
    const cs = getComputedStyle(a);
    return { outline: cs.outlineStyle + " " + cs.outlineWidth + " " + cs.outlineColor, boxShadow: cs.boxShadow.slice(0, 40) };
  });
  log("focus-ring", { vp: name, ...focus });

  await ctx.close();
}
await browser.close();
fs.writeFileSync(OUT + "/interact.json", JSON.stringify(report, null, 1));
