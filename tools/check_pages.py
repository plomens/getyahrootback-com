#!/usr/bin/env python3
"""Page gate: every HTML file under public/ must be internally consistent.

Checks, per page: title/description/lang/viewport/canonical present, one h1,
no skipped heading levels, no duplicate ids, every internal link + fragment and
every asset resolves on disk, images have alt, external links carry
rel=noopener, no inline <script> (the site CSP forbids it), every stylesheet and
script carries a ?v= token, title <= 70 chars.

Exit 0 clean, 1 with a per-kind breakdown.

Run: python3 tools/check_pages.py
"""
from __future__ import annotations

import re
import sys
from collections import defaultdict
from pathlib import Path
from urllib.parse import unquote, urljoin, urlsplit

from bs4 import BeautifulSoup

ROOT = Path(__file__).resolve().parent.parent / "public"
PAGES = sorted(ROOT.rglob("*.html"))
TITLE_MAX = 70
HEADING = re.compile(r"^h[1-6]$")


def page_url(p: Path) -> str:
    r = str(p.relative_to(ROOT))
    if r.endswith("/index.html"):
        return "/" + r[: -len("index.html")]
    return "/" + r


_soup: dict[Path, BeautifulSoup] = {}


def soup_of(p: Path) -> BeautifulSoup:
    if p not in _soup:
        _soup[p] = BeautifulSoup(p.read_text(errors="ignore"), "html.parser")
    return _soup[p]


def resolve(path: str, base: str) -> Path | None:
    """Map a site path (relative to `base`) onto a file in public/."""
    target = unquote(urlsplit(urljoin(base, path)).path)
    f = ROOT / target.lstrip("/")
    for cand in (f, f / "index.html", f.with_suffix(".html")):
        if cand.is_file():
            return cand
    return None


def main() -> int:
    problems: dict[str, list[str]] = defaultdict(list)
    links = assets = 0

    for p in PAGES:
        u = page_url(p)
        s = soup_of(p)

        def add(kind: str, detail: str) -> None:
            problems[kind].append(f"{u} :: {detail}")

        title = (s.title.string or "").strip() if s.title and s.title.string else ""
        if not title:
            add("no-title", "-")
        elif len(title) > TITLE_MAX:
            add("long-title", f"{len(title)} chars: {title[:80]}")
        if not s.html.get("lang"):
            add("no-lang", "-")
        if not s.find("meta", attrs={"name": "viewport"}):
            add("no-viewport", "-")
        desc = s.find("meta", attrs={"name": "description"})
        if not desc or not (desc.get("content") or "").strip():
            add("no-description", "-")
        if not s.find("link", rel=lambda v: v and "canonical" in v):
            add("no-canonical", "-")

        seen: dict[str, int] = {}
        for el in s.find_all(attrs={"id": True}):
            seen[el["id"]] = seen.get(el["id"], 0) + 1
        for i, n in seen.items():
            if n > 1:
                add("duplicate-id", f"{i} x{n}")

        h1 = s.find_all("h1")
        if len(h1) != 1:
            add("h1-count", str(len(h1)))
        levels = [int(h.name[1]) for h in s.find_all(HEADING)]
        if any(b > a + 1 for a, b in zip(levels, levels[1:])):
            add("heading-skip", "see page")

        for a in s.find_all("a", href=True):
            href = a["href"].strip()
            if not href:
                add("empty-href", a.get_text(" ", strip=True)[:40])
                continue
            if href == "#":
                add("dead-href", a.get_text(" ", strip=True)[:40])
                continue
            if href.startswith(("mailto:", "tel:", "javascript:", "data:")):
                continue
            sp = urlsplit(href)
            if sp.scheme or sp.netloc:
                if sp.hostname and sp.hostname.endswith("getyahrootback.com"):
                    if sp.path in ("", "/") and not sp.fragment:
                        add("self-link", href)
                continue
            target = p
            if sp.path:
                links += 1
                found = resolve(sp.path, u)
                if found is None:
                    add("broken-link", href)
                    continue
                target = found
            if sp.fragment and target is not None and sp.fragment != "top":
                frag = unquote(sp.fragment)
                ts = soup_of(target)
                if not ts.find(id=frag) and not ts.find("a", attrs={"name": frag}):
                    add("broken-anchor", href)

        for el in s.find_all(src=True) + s.find_all("link", href=True):
            if el.name == "link":
                rel = (el.get("rel") or [""])[0]
                if rel not in {
                    "stylesheet", "icon", "apple-touch-icon", "mask-icon",
                    "manifest", "preload", "modulepreload",
                }:
                    continue
            val = el.get("src") or el.get("href") or ""
            sp = urlsplit(val.strip())
            if sp.scheme or sp.netloc or val.startswith("data:"):
                continue
            assets += 1
            if not resolve(sp.path or "", u):
                add("broken-asset", f"{el.name} {val}")
            if el.name == "link" and (el.get("rel") or [""])[0] == "stylesheet" and "?v=" not in val:
                add("no-version-css", val)
            if el.name == "script" and sp.path and "?v=" not in val and not sp.path.startswith("/api/"):
                add("no-version-js", val)

        for img in s.find_all("img"):
            if "alt" not in img.attrs:
                add("img-no-alt", (img.get("src") or "")[:60])
            if not img.get("src") and not img.get("srcset"):
                add("img-no-src", str(img)[:60])

        for a in s.find_all("a", target="_blank"):
            rel = " ".join(a.get("rel") or [])
            if "noopener" not in rel and "noreferrer" not in rel:
                add("blank-noopener", (a.get("href") or "")[:60])

        for sc in s.find_all("script"):
            if not sc.get("src") and (sc.get("type") in (None, "text/javascript", "module")):
                body = sc.string or ""
                if body.strip():
                    add("inline-script-csp", f"{len(body)} chars")

    total = sum(len(v) for v in problems.values())
    print(f"check-pages: {len(PAGES)} pages, {links} internal links, {assets} assets")
    for kind in sorted(problems, key=lambda k: -len(problems[k])):
        v = problems[kind]
        print(f"  {kind}: {len(v)}")
        for line in v[:8]:
            print(f"    {line}")
        if len(v) > 8:
            print(f"    ... {len(v) - 8} more")
    if total:
        print(f"check-pages: FAIL ({total} issue(s))")
        return 1
    print("check-pages: ok")
    return 0


if __name__ == "__main__":
    sys.exit(main())
