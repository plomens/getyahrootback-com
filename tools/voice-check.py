#!/usr/bin/env python3
"""Flag stock AI/marketing phrases in public copy. Technical exceptions allowed."""
import os, pathlib, re, sys
ROOTS = [
    pathlib.Path(os.environ.get("UNBOLT_PUB") or "public"),
    # optional app sources, only scanned when they exist on this machine
    pathlib.Path.home() / "UnboltHub/app/src/main/res/values",
    pathlib.Path.home() / "polyqon-web/apk/assets",
]
BANNED = [
    r"\bdelve\b", r"\bseamless(ly)?\b", r"\brobust\b", r"\bleverage\b",
    r"\bgame[- ]chang", r"\bcutting[- ]edge\b", r"\brevolutioniz", r"\bin today'?s\b",
    r"look no further", r"\btapestry\b", r"\btestament\b", r"\bmeticulous",
    r"\bmyriad\b", r"\bplethora\b", r"\bembark", r"\brealm\b", r"\bpivotal\b",
    r"\butiliz", r"\bfacilitate\b", r"excited to announce", r"\bthrilled\b",
    r"\bproud to announce\b", r"\bempower", r"\bunleash", r"\bwhether you'?re\b",
    r"everything you need", r"more than just", r"\bnot just\b", r"world of",
    # found in the 2026-11-04 human-voice audit
    r"\bquietly\b", r"which is exactly why", r"\bhonestly scored\b",
    r"the honest ranking", r"\bto be honest\b", r"\bthe honest (map|part|board|truth)\b",
    r"\bin a world\b", r"unlock the (power|potential)",
    # "journey" is not listed: /journeys/ is a real section of this site.
]
ALLOW = [r"elevated privileges", r"privilege escalation"]
hits = []
for root in ROOTS:
    if not root.exists(): continue
    for p in root.rglob("*"):
        if p.suffix not in {".html", ".xml", ".js"}: continue
        try: s = p.read_text(errors="ignore")
        except OSError: continue
        if p.suffix == ".js":
            # Comments are not published copy; only the strings are.
            s = re.sub(r"/\*.*?\*/", "", s, flags=re.S)
            s = re.sub(r"(?m)//.*$", "", s)
        if p.suffix in (".html", ".xml"):
            # CSS and HTML comments are not published copy.
            s = re.sub(r"/\*.*?\*/", "", s, flags=re.S)
            s = re.sub(r"<!--.*?-->", "", s, flags=re.S)
        for pat in BANNED:
            for m in re.finditer(pat, s, re.I):
                ctx = s[max(0, m.start()-60):m.end()+60].replace("\n", " ")
                if any(re.search(a, ctx, re.I) for a in ALLOW): continue
                hits.append(f"{p}:{s[:m.start()].count(chr(10))+1}: {ctx[:160]}")
if hits:
    print("\n".join(hits)); print(f"\n{len(hits)} hit(s)"); sys.exit(1)
print("voice check: clean")
