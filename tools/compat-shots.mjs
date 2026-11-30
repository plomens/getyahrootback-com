import { chromium } from "playwright";
import path from "node:path";
import fs from "node:fs";
const HOME = process.env.HOME || "/home";
const BASE = "http://127.0.0.1:8099";
const tag = process.argv[2] || "shots";
const dir = `${path.dirname(new URL(import.meta.url).pathname)}/compat-out/${tag}`;
fs.mkdirSync(dir, { recursive: true });
const shots = [
  ["/", 280, 653], ["/", 320, 568], ["/", 390, 844], ["/", 673, 808],
  ["/", 768, 1024], ["/", 1440, 900], ["/", 2560, 1080],
  ["/downloads/", 320, 568], ["/downloads/", 1440, 900],
  ["/devices/", 768, 1024], ["/devices/submit/", 320, 568],
  ["/tools/polyqon/", 390, 844], ["/evidence/", 673, 808],
];
const browser = await chromium.launch();
for (const [p, w, h] of shots) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, isMobile: w < 700 });
  const page = await ctx.newPage();
  await page.goto(BASE + p, { waitUntil: "load" });
  await page.waitForTimeout(200);
  const name = `${p.replace(/\W+/g, "_") || "home"}-${w}x${h}.png`;
  await page.screenshot({ path: `${dir}/${name}` });
  if (p === "/" || p === "/downloads/") await page.screenshot({ path: `${dir}/${name.replace(".png", "-full.png")}`, fullPage: true });
  await ctx.close();
}
await browser.close();
console.log("shots ->", dir, fs.readdirSync(dir).length, "files");
