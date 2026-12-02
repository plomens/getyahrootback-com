#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-3.0-or-later
"""Flags wording that repeats inside a page. Removes nothing; prints candidates.

A sentence said twice on one page is usually safe to say once. A sentence that only looks
duplicated may carry a second fact — check by hand before cutting.
"""
from __future__ import annotations

import collections
import pathlib
import re
import sys

FILLER = [
    "it is worth noting", "it's worth noting", "needless to say", "at the end of the day",
    "in conclusion", "as we all know", "in today's", "in today’s", "delve", "seamless",
    "cutting-edge", "revolutionary", "game-changer", "unlock the potential", "a testament to",
    "it's important to note", "it is important to note", "not just", "not only",
]

def text_of(html: str) -> str:
    m = re.search(r'<article class="content">(.*?)</article>', html, re.S)
    body = m.group(1) if m else html
    body = re.sub(r'<script.*?</script>', ' ', body, flags=re.S)
    return re.sub(r'\s+', ' ', re.sub(r'<[^>]+>', ' ', body)).strip()

def main(root: str) -> int:
    pages = sorted(pathlib.Path(root).rglob('index.html'))
    total_words = 0
    dup_pages = []
    filler_hits = []
    for p in pages:
        s = p.read_text(errors='ignore')
        t = text_of(s)
        words = len(t.split())
        total_words += words
        sents = [x.strip() for x in re.split(r'(?<=[.!?])\s+', t) if len(x.strip()) > 60]
        counts = collections.Counter(sents)
        repeated = [(c, x) for x, c in counts.items() if c >= 2]
        if repeated:
            dup_pages.append((str(p), repeated[:4]))
        low = t.lower()
        hits = [f for f in FILLER if f in low]
        if hits:
            filler_hits.append((str(p), hits))
    print(f"pages: {len(pages)}  total words: {total_words}")
    print(f"pages with a repeated sentence inside the page: {len(dup_pages)}")
    for p, reps in dup_pages[:12]:
        print(f"  {p}")
        for c, x in reps:
            print(f"     {c}x {x[:100]}")
    print(f"pages with filler phrasing: {len(filler_hits)}")
    for p, hits in filler_hits[:12]:
        print(f"  {p}: {', '.join(hits)}")
    return 0

if __name__ == '__main__':
    sys.exit(main(sys.argv[1] if len(sys.argv) > 1 else 'public'))
