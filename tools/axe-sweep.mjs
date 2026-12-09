/**
 * axe-core sweep over EVERY page in public/, in both colour schemes.
 * Same ruleset and same known-false-positive filter as axe-scan.mjs; this is
 * the exhaustive gate, axe-scan is the quick representative sample.
 *
 * Usage: BASE=http://127.0.0.1:8099 node tools/axe-sweep.mjs [OUT.json]
 */
import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";
const HOME = process.env.HOME || "/home";

const AXE = HOME + "/.npm-global/lib/node_modules/@axe-core/cli/node_modules/axe-core/axe.min.js";
const axeSrc = fs.readFileSync(AXE, "utf8");
const BASE = process.env.BASE || "http://127.0.0.1:8099";
const SKIN = process.env.SKIN || "";
const ROOT = path.resolve(import.meta.dirname, "..", "public");
const OUT = process.argv[2] || path.join(import.meta.dirname, "audit-out", "axe-sweep.json");

function walk(dir) {
  const out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...walk(p));
    else if (e.name.endsWith(".html")) out.push(p);
  }
  return out;
}
const pages = walk(ROOT).sort().map((p) => {
  const r = path.relative(ROOT, p);
  return "/" + (r.endsWith("index.html") ? r.slice(0, -"index.html".length) : r.slice(0, -".html".length));
});

const browser = await chromium.launch({ args: ["--no-sandbox"], ...(process.env.PLAYWRIGHT_CHROME ? { executablePath: process.env.PLAYWRIGHT_CHROME } : {}) });
const results = [];
const start = Date.now();
for (const scheme of ["dark", "light"]) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, colorScheme: scheme, reducedMotion: "reduce" });
  const page = await ctx.newPage();
  if (SKIN) {
    await page.goto(BASE + "/", { waitUntil: "load", timeout: 30000 });
    await page.evaluate((s) => localStorage.setItem("unbolt_skin", s), SKIN);
  }
  let i = 0;
  for (const p of pages) {
    try {
      await page.goto(BASE + p, { waitUntil: "load", timeout: 30000 });
      await page.waitForTimeout(150);
      // evaluate() runs through CDP and is not subject to the page CSP
      await page.evaluate(axeSrc + "\n;window.__axe = axe;");
      const r = await page.evaluate(async () => {
        const res = await window.__axe.run(document, {
          runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"] },
          resultTypes: ["violations"],
        });
        return res.violations.map((v) => ({
          id: v.id, impact: v.impact, help: v.help, nodes: v.nodes.length,
          target: v.nodes[0]?.target?.join(" ").slice(0, 90),
          sample: (v.nodes[0]?.html || "").slice(0, 120),
        }));
      });
      for (const v of r) {
        if (v.id === "color-contrast" && (v.target || "").includes("start-n")) continue;
        results.push({ scheme, page: p, ...v });
      }
    } catch (exc) {
      results.push({ scheme, page: p, id: "NAV-FAIL", impact: "serious", help: String(exc).slice(0, 120), nodes: 1, target: "", sample: "" });
    }
    if (++i % 100 === 0) process.stderr.write(`${scheme} ${i}/${pages.length} ${Math.round((Date.now() - start) / 1000)}s\n`);
  }
  await ctx.close();
}
await browser.close();

const agg = new Map();
for (const r of results) {
  const k = `${r.scheme} · ${r.impact} · ${r.id} · ${r.help}`;
  const c = agg.get(k) || { n: 0, pages: new Set(), target: r.target, sample: r.sample };
  c.n++; c.pages.add(r.page);
  agg.set(k, c);
}
console.log(`\n${pages.length} pages x 2 schemes, ${results.length} violation record(s)`);
for (const [k, v] of [...agg.entries()].sort((a, b) => b[1].n - a[1].n)) {
  console.log(`${String(v.n).padStart(3)}  ${k}`);
  console.log(`      e.g. ${[...v.pages][0]} → ${v.target}`);
  console.log(`      ${v.sample}`);
}
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, JSON.stringify(results, null, 1));
