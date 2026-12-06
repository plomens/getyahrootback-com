#!/usr/bin/env python3
"""Browser sweep: every page at phone and desktop width.

For each page/viewport it records console errors, requests that failed or
returned >= 400, images that loaded but have no pixels, and horizontal overflow
(documented with the offending elements). Output is JSON plus a summary.

The visit counter (and, on a plain static server, extensionless worker routes)
404 by design, so those are filtered unless --strict is passed.

Run: python3 tools/check_pages_browser.py [SITE] [OUT.json]
     python3 tools/check_pages_browser.py http://127.0.0.1:8799 /tmp/audit.json
"""
from __future__ import annotations

import json
import sys
import time
from collections import Counter
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent / "public"
KNOWN_NOISE = ("/__counter__", "/__downloads__", "/api/")
VIEWPORTS = ((390, 844, "phone"), (1440, 900, "desktop"))


def urls() -> list[str]:
    out = []
    for p in sorted(ROOT.rglob("*.html")):
        r = "/" + str(p.relative_to(ROOT))
        out.append(r[: -len("index.html")] if r.endswith("/index.html") else r[: -len(".html")])
    return out


def main() -> int:
    site = (sys.argv[1] if len(sys.argv) > 1 else "https://www.getyahrootback.com").rstrip("/")
    out_path = Path(sys.argv[2] if len(sys.argv) > 2 else "/tmp/site-browser-audit.json")
    pages = urls()
    findings = []
    start = time.time()

    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel="chrome", args=["--no-sandbox"])
        for width, height, name in VIEWPORTS:
            ctx = browser.new_context(viewport={"width": width, "height": height})
            page = ctx.new_page()
            page.set_default_timeout(20000)
            page.on("dialog", lambda d: d.dismiss())
            current: dict = {}
            page.on("console", lambda m: current["console"].append(m.text[:300]) if m.type == "error" else None)
            page.on("requestfailed", lambda q: current["failed"].append(f"{q.url[:140]} {q.failure}"))
            page.on(
                "response",
                lambda q: current["bad_status"].append(f"{q.status} {q.url[:140]}")
                if q.status >= 400 and not any(n in q.url for n in KNOWN_NOISE) else None,
            )
            for i, path in enumerate(pages):
                rec: dict = {"url": path, "vp": name, "console": [], "failed": [],
                             "bad_status": [], "broken_img": [], "overflow": None}
                current.clear()
                current.update(rec)
                try:
                    page.goto(site + path, wait_until="domcontentloaded", timeout=30000)
                    page.wait_for_timeout(350)
                    m = page.evaluate("""() => {
                      const de = document.documentElement, bad = [];
                      for (const img of document.images)
                        if (img.getAttribute('src') && img.complete && img.naturalWidth === 0)
                          bad.push(img.currentSrc || img.getAttribute('src'));
                      let ov = null;
                      if (de.scrollWidth > de.clientWidth + 1) {
                        const off = [];
                        for (const el of document.querySelectorAll('body *')) {
                          const r = el.getBoundingClientRect();
                          if (!r.width) continue;
                          if (r.right > de.clientWidth + 1 || r.left < -1) {
                            const s = getComputedStyle(el);
                            if (s.position === 'fixed' || s.visibility === 'hidden' || s.display === 'none') continue;
                            off.push({t: el.tagName, c: String(el.className).slice(0, 50),
                                      l: Math.round(r.left), r: Math.round(r.right)});
                            if (off.length >= 4) break;
                          }
                        }
                        ov = {scrollW: de.scrollWidth, clientW: de.clientWidth, offenders: off};
                      }
                      return {imgs: bad.slice(0, 5), ov};
                    }""")
                    rec["broken_img"] = m["imgs"]
                    rec["overflow"] = m["ov"]
                except Exception as exc:  # noqa: BLE001
                    rec["console"].append("NAV-FAIL " + str(exc)[:200])
                if any(rec[k] for k in ("console", "failed", "bad_status", "broken_img", "overflow")):
                    findings.append(rec)
                if i % 50 == 0:
                    print(f"{name} {i}/{len(pages)} {int(time.time() - start)}s", flush=True)
            ctx.close()
        browser.close()

    out_path.write_text(json.dumps(findings, indent=1))
    kinds = Counter(
        "console" if f["console"] else
        "failed" if f["failed"] else
        "status" if f["bad_status"] else
        "img" if f["broken_img"] else "overflow" for f in findings
    )
    print(f"DONE {len(pages)} pages x {len(VIEWPORTS)} viewports, "
          f"{len(findings)} with findings, {int(time.time() - start)}s -> {out_path}")
    print("kinds:", dict(kinds))
    for f in findings[:20]:
        print(f"  {f['vp']} {f['url']} ->",
              {k: v for k, v in f.items() if k not in ('url', 'vp') and v})
    return 1 if findings else 0


if __name__ == "__main__":
    sys.exit(main())
