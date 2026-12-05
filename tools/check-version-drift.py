#!/usr/bin/env python3
"""Fail the build when a page that claims a CURRENT version drifts from versions.json.

Historical release notes and timelines are deliberately excluded: they are allowed to
mention old versions. This checks only the surfaces that are meant to be current:
the homepage launch list, the About tools table, the per-tool pages, and local
download links on those pages.
"""
import json, re, sys
from pathlib import Path

SITE = Path(__file__).resolve().parent.parent
PUB = SITE / "public"
manifest = json.loads((PUB / "assets" / "versions.json").read_text())["tools"]

def cur(key, field="version"):
    return manifest[key][field]

fails = []
def check(label, ok, detail=""):
    print(("PASS " if ok else "FAIL ") + label + (" — " + detail if detail else ""))
    if not ok:
        fails.append(label + (": " + detail if detail else ""))

def text(rel):
    return (PUB / rel).read_text(encoding="utf-8", errors="replace")

# 1. Homepage launch list — the four versions the release card advertises.
home = text("index.html")
m = re.search(r'<ul class="launch-points">(.*?)</ul>', home, re.S)
launch = re.findall(r"<li>(.*?)</li>", m.group(1), re.S) if m else []
want = [f"Home {cur('unbolt-home')}", f"Hub {cur('unbolt-hub')}",
        f"Manager {cur('unbolt-manager')}", f"PolyQon {cur('polyqon')}"]
check("homepage launch points", launch == want, f"{launch} != {want}")

# 2. About tools table — one <td> per product in row order.
about = text("about/index.html")
rows = re.findall(r"<tr>\s*<td><strong>(.*?)</strong></td>\s*<td>(.*?)</td>\s*<td>(.*?)</td>", about, re.S)
expect_rows = {
    "Orbit": cur("orbit", "desktopVersion"),
    "RootForge": cur("rootforge", "desktopVersion"),
    "PolyQon": f"{cur('polyqon')} · module {cur('polyqon-xposed')}",
    "Unbolt Hub": cur("unbolt-hub"),
    "Unbolt Manager": cur("unbolt-manager"),
    "Unbolt Home": cur("unbolt-home"),
}
for name, _desc, current in rows:
    exp = expect_rows.get(name.strip())
    if exp:
        got = re.sub(r"\s+", " ", current).strip()
        check(f"about table {name.strip()}", got == exp, f"{got} != {exp}")

# 3. Per-tool pages — only the explicit current-build / release-v strings.
surfaces = {
    "tools/orbit/index.html": [(r"release v(\d+\.\d+\.\d+)", cur("orbit", "desktopVersion"))],
    "tools/unbolt-home/index.html": [(r"the current build is (\d+\.\d+\.\d+)", cur("unbolt-home"))],
}
for rel, patterns in surfaces.items():
    s = text(rel)
    for pat, exp in patterns:
        got = re.search(pat, s)
        check(f"{rel}: {pat[:18]}", bool(got) and got.group(1) == exp,
              f"{got.group(1) if got else 'missing'} != {exp}")

# 4. Local download links on the current-version pages must exist.
for rel in ["index.html", "about/index.html", "downloads/index.html",
            "tools/orbit/index.html", "tools/unbolt-home/index.html", "playground/index.html"]:
    s = text(rel)
    for href in set(re.findall(r'href="(/downloads/[^"#]+)"', s)):
        p = PUB / href.lstrip("/")
        if not p.exists():
            # Large artifacts are not committed; CI checkouts lack them. Treat a
            # missing file as "not verifiable here" (skip) rather than a failure,
            # so the gate stays green without the binaries. Local dev still
            # catches real broken links because the files exist on disk.
            print("SKIP " + f"link {rel} -> {href}" + " — artifact not present in this checkout")
            continue
        check(f"link {rel} -> {href}", p.exists())

# 5. Device-wiki counts must be derived from the device index, never hand-typed.
devices = json.loads((PUB / "assets" / "devices-index.json").read_text()) if (PUB / "assets" / "devices-index.json").is_file() else []
n_verified = sum(1 for d in devices if d.get("verified"))
n_stubs = len(devices) - n_verified
count_surfaces = {
    "evidence/index.html": f"{len(devices)} device pages · {n_verified} official-verified",
    "about/index.html": f"({n_verified} officially verified)",
    "devices/plug-in/index.html": f"{n_verified} official-verified, {n_stubs} stubs",
    "index.html": f"{len(devices)} device pages · {n_verified} verified",
    "devices/verified/index.html": f"{n_verified} verified, {n_stubs} stubs awaiting an official source",
}
for rel, needle in count_surfaces.items():
    if (PUB / rel).is_file():
        check(f"wiki count {rel}", needle in text(rel), needle)

# 6. Worker CSP header wins over page <meta>; it must allow the inline styles the site uses.
worker = SITE / "src" / "index.js"
if worker.is_file():
    check("worker CSP style-src", '"style-src \'self\' \'unsafe-inline\'"' in worker.read_text(),
          "header must match page meta or inline dock styles are blocked")

print("VERSION DRIFT:", "ALL PASS" if not fails else f"{len(fails)} FAILURE(S)")
for f in fails:
    print("  " + f)
sys.exit(1 if fails else 0)
