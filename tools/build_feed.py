#!/usr/bin/env python3
"""Generate public/feed.xml (Atom) from the newest HTML pages.

Runs on every deploy via wrangler's build command. Static-site friendly:
titles/descriptions come from the pages themselves, timestamps from mtimes.
"""
from __future__ import annotations

import datetime as dt
import html
import os
import pathlib
import re

PUB = pathlib.Path(__file__).resolve().parent.parent / "public"
BASE = "https://www.getyahrootback.com"
OUT = PUB / "feed.xml"

entries = []
for p in PUB.rglob("*.html"):
    rel = p.relative_to(PUB).as_posix()
    if rel == "404.html" or rel.startswith("offline/"):
        continue
    if rel.endswith("/index.html"):
        rel = rel[: -len("index.html")]
    elif rel.endswith(".html"):
        rel = rel[:-5]
    url = f"{BASE}/{rel}"
    s = p.read_text(encoding="utf-8", errors="replace")
    if re.search(r'<meta\s+name="robots"\s+content="[^"]*noindex', s, re.I):
        continue
    title = (re.search(r"<title>([^<]*)</title>", s) or [None, rel])[1]
    desc = (re.search(r'<meta name="description" content="([^"]*)"', s) or [None, ""])[1]
    entries.append((p.stat().st_mtime, url, html.unescape(title), html.unescape(desc)))

entries.sort(reverse=True)
# Deterministic when SOURCE_DATE_EPOCH is pinned (drift gate), so regeneration
# cannot move timestamps just because a build touched page mtimes.
pin = os.environ.get("SOURCE_DATE_EPOCH", "")
if pin:
    now = dt.datetime.fromtimestamp(int(pin), dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
elif entries:
    now = dt.datetime.fromtimestamp(max(ts for ts, *_ in entries), dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
else:
    now = dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")

def esc(x: str) -> str:
    return html.escape(x, quote=True)

parts = [
    '<?xml version="1.0" encoding="utf-8"?>',
    '<feed xmlns="http://www.w3.org/2005/Atom">',
    "  <title>Unbolt Inc. — updates</title>",
    f'  <link href="{BASE}/feed.xml" rel="self"/>',
    f'  <link href="{BASE}/"/>',
    f"  <updated>{now}</updated>",
    f"  <id>{BASE}/feed.xml</id>",
    "  <author><name>Unbolt Inc.</name></author>",
]
for ts, url, title, desc in entries[:30]:
    stamp = (dt.datetime.fromtimestamp(int(pin), dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
             if pin else dt.datetime.fromtimestamp(ts, dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"))
    parts += [
        "  <entry>",
        f"    <title>{esc(title)}</title>",
        f'    <link href="{url}"/>',
        f"    <id>{url}</id>",
        f"    <updated>{stamp}</updated>",
        f"    <summary>{esc(desc)}</summary>",
        "  </entry>",
    ]
parts.append("</feed>")
OUT.write_text("\n".join(parts) + "\n", encoding="utf-8")
print(f"wrote {OUT.relative_to(PUB.parent)} ({len(entries[:30])} entries)")
