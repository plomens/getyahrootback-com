#!/usr/bin/env python3
"""Generate public/sitemap.xml from the pages that actually exist.

Replaces the hand-maintained sitemap, so new device pages, /search/ and
/security/ are discoverable without a second edit.
"""
from __future__ import annotations

import os
import pathlib
import xml.sax.saxutils as sx

PUB = pathlib.Path(os.environ.get("UNBOLT_PUB") or (pathlib.Path(__file__).resolve().parent.parent / "public"))
OUT = PUB / "sitemap.xml"
BASE = "https://www.getyahrootback.com"

urls = set()
for path in PUB.rglob("*.html"):
    rel = path.relative_to(PUB).as_posix()
    if rel == "404.html" or rel.startswith("offline/"):
        continue
    if rel == "index.html":
        urls.add("/")
    elif rel.endswith("/index.html"):
        urls.add("/" + rel[: -len("index.html")])
    elif rel.endswith(".html"):
        urls.add("/" + rel[:-5])
    else:
        urls.add("/" + rel)

lines = ['<?xml version="1.0" encoding="UTF-8"?>', '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">']
for url in sorted(urls):
    lines.append(f"  <url><loc>{sx.escape(BASE + url)}</loc></url>")
lines.append("</urlset>")
OUT.write_text("\n".join(lines) + "\n", encoding="utf-8")
print(f"wrote {OUT.relative_to(PUB.parent)} — {len(urls)} URLs")
