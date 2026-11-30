#!/usr/bin/env python3
"""Build the static search index for /search/.

The index is deliberately small: title, description, headings and a short
excerpt per page. Full-text ranking happens in the browser, so there is no
search service, no query logging and no third-party request.
"""
from __future__ import annotations

import html
import json
import os
import pathlib
import re

PUB = pathlib.Path(os.environ.get("UNBOLT_PUB") or (pathlib.Path(__file__).resolve().parent.parent / "public"))
OUT = PUB / "assets" / "search-index.json"

TAG = re.compile(r"<[^>]+>")
WS = re.compile(r"\s+")


def text_of(fragment: str) -> str:
    fragment = re.sub(r"<(script|style|svg)\b.*?</\1>", " ", fragment, flags=re.S | re.I)
    fragment = re.sub(r"<!--.*?-->", " ", fragment, flags=re.S)
    return WS.sub(" ", html.unescape(TAG.sub(" ", fragment))).strip()


def url_for(path: pathlib.Path) -> str:
    rel = path.relative_to(PUB).as_posix()
    if rel == "index.html":
        return "/"
    if rel.endswith("/index.html"):
        return "/" + rel[: -len("index.html")]
    if rel.endswith(".html"):
        return "/" + rel[:-5]
    return "/" + rel


pages = []
for path in sorted(PUB.rglob("*.html")):
    rel = path.relative_to(PUB).as_posix()
    if rel == "404.html" or rel.startswith("search/"):
        continue
    src = path.read_text(encoding="utf-8", errors="replace")
    if re.search(r'<meta\s+name="robots"\s+content="[^"]*noindex', src, re.I):
        continue
    title = (re.search(r"<title>([^<]*)</title>", src, re.I) or [None, ""])[1]
    desc = (re.search(r'<meta\s+name="description"\s+content="([^"]*)"', src, re.I) or [None, ""])[1]
    main = re.search(r"<main\b[^>]*>(.*?)</main>", src, re.S | re.I)
    body = main.group(1) if main else src
    headings = " · ".join(
        t for t in (text_of(h) for h in re.findall(r"<h[1-3]\b[^>]*>(.*?)</h[1-3]>", body, re.S | re.I)) if t
    )
    body_text = text_of(body)
    # Keep the index lean; ranking mostly uses title/headings, the excerpt is
    # for snippets and for matching a rare term in the body.
    excerpt = body_text[:1100]
    url = url_for(path)
    category = url.strip("/").split("/")[0] if url != "/" else "home"
    pages.append(
        {
            "u": url,
            "t": html.unescape(title).strip(),
            "d": html.unescape(desc).strip(),
            "h": headings[:400],
            "k": excerpt,
            "c": category,
        }
    )

OUT.write_text(json.dumps(pages, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
size = OUT.stat().st_size
print(f"wrote {OUT.relative_to(PUB.parent)} — {len(pages)} pages, {size / 1024:.1f} KiB")
