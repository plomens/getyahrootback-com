import { chromium } from "playwright";
const BASE = process.env.BASE || "http://127.0.0.1:8099";
const vps = [
  ["fold-cover", 280, 653], ["iphone-se1", 320, 568], ["galaxy-s-mini", 360, 640],
  ["iphone-14", 390, 844], ["fold6-inner", 673, 808], ["ipad", 768, 1024],
  ["ipad-land", 1024, 768], ["macbook", 1440, 900], ["uw-fhd", 2560, 1080],
  ["uhd", 3840, 2160],
];
const browser = await chromium.launch({ args: ["--no-sandbox"] });
const rows = [];
for (const [name, width, height] of vps) {
  const ctx = await browser.newContext({ viewport: { width, height }, isMobile: width < 700 });
  const page = await ctx.newPage();

  await page.goto(BASE + "/", { waitUntil: "load" });
  const home = await page.evaluate(() => {
    const dock = document.querySelector(".dock");
    const items = [...document.querySelectorAll(".dock a")].map((a) => {
      const r = a.getBoundingClientRect();
      return { w: Math.round(r.width), h: Math.round(r.height) };
    });
    const lbl = document.querySelector(".dock-label");
    const tiny = [...document.querySelectorAll("body *")].filter((e) => {
      const cs = getComputedStyle(e);
      if (cs.display === "none" || cs.visibility === "hidden" || cs.clipPath === "inset(50%)") return false;
      if (!e.children.length && !e.textContent.trim()) return false;
      const fs = parseFloat(cs.fontSize);
      return fs > 0 && fs < 10 && e.getBoundingClientRect().height > 0;
    }).length;
    return {
      overflowX: Math.max(0, document.documentElement.scrollWidth - document.documentElement.clientWidth),
      dockMinW: Math.min(...items.map((i) => i.w)),
      dockMinH: Math.min(...items.map((i) => i.h)),
      dockVisible: !!dock && dock.getBoundingClientRect().height > 0,
      labelFont: lbl && getComputedStyle(lbl).fontSize,
      labelVisible: lbl && lbl.getBoundingClientRect().width > 2,
      sub10px: tiny,
    };
  });

  await page.goto(BASE + "/devices/submit/", { waitUntil: "load" });
  const det = await page.evaluate(() => {
    const out = [];
    for (const s of document.querySelectorAll("details summary")) {
      const r = s.getBoundingClientRect();
      out.push({ h: Math.round(r.height), font: getComputedStyle(s).fontSize });
    }
    return out;
  });

  await page.goto(BASE + "/downloads/", { waitUntil: "load" });
  const hc = await page.evaluate(() => {
    const b = document.querySelector(".hash-copy");
    if (!b) return null;
    const r = b.getBoundingClientRect();
    return { w: Math.round(r.width), h: Math.round(r.height) };
  });

  rows.push({ vp: name, size: width + "x" + height, ...home, summaries: det, hashCopy: hc });
  console.log(JSON.stringify(rows[rows.length - 1]));
  await ctx.close();
}
await browser.close();
const bad = rows.filter((r) => r.overflowX > 0 || r.dockMinW < 24 || r.sub10px > 0 || r.summaries.some((s) => s.h < 24) || (r.hashCopy && r.hashCopy.h < 24));
console.log("\nFAILING:", bad.length, bad.map((b) => b.vp).join(","));
