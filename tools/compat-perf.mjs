/**
 * Smoothness + cost harness. Measures what Lighthouse can't:
 *  - which CSS animations are running and which properties they drive
 *  - frame pacing during a scripted scroll (p50/p95/worst, dropped frames)
 *  - main-thread work: layouts, style recalcs, task time
 *  - request/byte weight
 *
 * NODE_PATH not needed: run from the repo, playwright is linked in node_modules.
 */
import { chromium } from "playwright";

const BASE = process.env.BASE || "http://127.0.0.1:8099";
const PAGES = (process.env.PAGES || "/,/devices/,/downloads/,/tools/polyqon/").split(",");
const VPS = [
  ["phone", 390, 844, 4],
  ["fold-inner", 673, 808, 4],
  ["desktop", 1440, 900, 1],
];

const browser = await chromium.launch({ args: ["--no-sandbox", "--enable-gpu-rasterization"], ...(process.env.PLAYWRIGHT_CHROME ? { executablePath: process.env.PLAYWRIGHT_CHROME } : {}) });
const rows = [];

for (const [vpName, width, height, cpu] of VPS) {
  for (const p of PAGES) {
    const ctx = await browser.newContext({ viewport: { width, height }, isMobile: width < 700 });
    const page = await ctx.newPage();
    const cdp = await ctx.newCDPSession(page);
    await cdp.send("Performance.enable");
    if (cpu > 1) await cdp.send("Emulation.setCPUThrottlingRate", { rate: cpu });

    const net = { n: 0, bytes: 0 };
    page.on("response", async (r) => {
      net.n++;
      try { const h = r.headers(); if (h["content-length"]) net.bytes += +h["content-length"]; } catch {}
    });

    await page.goto(BASE + p, { waitUntil: "load", timeout: 40000 });
    await page.waitForTimeout(600);

    // which CSS animations exist, and the properties they drive
    const anims = await page.evaluate(() => {
      if (!document.getAnimations) return [];
      return document.getAnimations()
        .filter((a) => a.constructor.name === "CSSAnimation")
        .map((a) => {
          const t = a.effect && a.effect.getKeyframes ? a.effect.getKeyframes() : [];
          const props = new Set();
          for (const k of t) for (const key of Object.keys(k)) if (!["offset", "computedOffset", "easing", "composite"].includes(key)) props.add(key);
          const el = a.effect.target;
          return {
            name: a.animationName,
            props: [...props],
            target: el ? el.tagName.toLowerCase() + "." + (el.className || "").toString().split(" ")[0] : "?",
            running: a.playState === "running",
            iterations: a.effect.getTiming().iterations,
            dur: a.effect.getTiming().duration,
          };
        });
    });
    const costly = anims.filter((a) => a.props.some((p) => !/^(transform|opacity|translate|rotate|scale|filter|offset)/.test(p)));

    const before = await cdp.send("Performance.getMetrics");
    const m0 = Object.fromEntries(before.metrics.map((m) => [m.name, m.value]));

    // scripted scroll, one rAF step per ~16ms target, frame durations recorded in-page
    const scroll = await page.evaluate(async () => {
      const frames = [];
      const h = document.scrollingElement;
      const max = h.scrollHeight - h.clientHeight;
      let last = performance.now();
      const step = Math.max(40, Math.round(max / 90));
      return await new Promise((resolve) => {
        let y = 0;
        function tick() {
          const now = performance.now();
          if (last) frames.push(now - last);
          last = now;
          y += step;
          h.scrollTop = y;
          if (y < max) requestAnimationFrame(tick);
          else {
            frames.shift();
            const sorted = [...frames].sort((a, b) => a - b);
            const q = (p) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))] || 0;
            resolve({
              frames: frames.length,
              p50: +q(0.5).toFixed(1),
              p95: +q(0.95).toFixed(1),
              worst: +q(0.999).toFixed(1),
              over32: frames.filter((f) => f > 32).length,
              over50: frames.filter((f) => f > 50).length,
              docH: h.scrollHeight,
            });
          }
        }
        requestAnimationFrame(tick);
      });
    });

    const after = await cdp.send("Performance.getMetrics");
    const m1 = Object.fromEntries(after.metrics.map((m) => [m.name, m.value]));
    const d = (k) => +(m1[k] - m0[k]).toFixed(3);

    rows.push({
      vp: vpName, size: `${width}x${height}`, cpu: cpu + "x", page: p,
      ...scroll,
      layouts: d("LayoutCount"), recalc: d("RecalcStyleCount"),
      taskMs: Math.round(d("TaskDuration") * 1000),
      scriptMs: Math.round(d("ScriptDuration") * 1000),
      layoutMs: Math.round(d("LayoutDuration") * 1000),
      recalcMs: Math.round(d("RecalcStyleDuration") * 1000),
      anims: anims.length, costlyAnims: costly.length,
      costlySample: [...new Set(costly.map((a) => a.name + "[" + a.props.join("+") + "]"))].slice(0, 6),
      reqs: net.n,
    });
    console.log(JSON.stringify(rows[rows.length - 1]));
    await ctx.close();
  }
}
await browser.close();
console.log("\n=== slowest frame pacing ===");
[...rows].sort((a, b) => b.p95 - a.p95).slice(0, 6)
  .forEach((r) => console.log(`${r.page} @${r.vp} cpu${r.cpu}  p50=${r.p50}ms p95=${r.p95}ms worst=${r.worst}ms frames>32ms=${r.over32} layoutMs=${r.layoutMs} recalcMs=${r.recalcMs} costlyAnims=${r.costlyAnims}`));
