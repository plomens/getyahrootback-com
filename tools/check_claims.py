#!/usr/bin/env python3
"""Fail the build if the device counts printed on the site disagree with the data.

The device wiki is generated; the numbers in the prose are not. This is the guard
that keeps a public claim ("289 device pages, 25 officially verified") true.
"""
import json, pathlib, re, sys

SITE = pathlib.Path(__file__).resolve().parent.parent
PUBLIC = SITE / "public"
INDEX = PUBLIC / "assets" / "devices-index.json"

items = json.loads(INDEX.read_text())
items = items if isinstance(items, list) else items.get("devices", [])
total = len(items)
verified = sum(1 for x in items if x.get("verified") is True)
pending = total - verified

expected = {
    "device pages": total,
    "official-verified": verified,
    "stubs": pending,
}
# phrases the copy uses, with the number they must carry
CLAIMS = [
    (rf"(\d+) device pages", "device pages"),
    (rf"(\d+) official-verified", "official-verified"),
    (rf"(\d+) devices are officially verified", "official-verified"),
    (rf"(\d+) stubs", "stubs"),
]
bad = []
for p in PUBLIC.rglob("*.html"):
    s = p.read_text(errors="ignore")
    for pat, key in CLAIMS:
        for m in re.finditer(pat, s):
            n = int(m.group(1))
            if n != expected[key]:
                bad.append(f"{p.relative_to(PUBLIC)}: '{m.group(0)}' should be {expected[key]}")
if bad:
    print("\n".join(bad))
    print(f"\ncheck-claims: {len(bad)} stale number(s) — data says {total} pages / {verified} verified / {pending} pending")
    sys.exit(1)
print(f"check-claims: ok ({total} pages, {verified} verified, {pending} pending)")
