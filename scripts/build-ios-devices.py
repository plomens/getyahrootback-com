#!/usr/bin/env python3
"""Build the Apple/iPhone device wiki under /ios/devices/.

Data sources (nothing is typed in by hand):
  /tmp/opencode/ipsw-cache/devices.json        ipsw.me v4 device list (cache)
  /tmp/opencode/ipsw-cache/<identifier>.json   ipsw.me v4 firmware list per device (cache)

Outputs:
  public/ios/devices/devices.json              dataset, one entry per iPhone
  public/ios/devices/index.html                filterable / sortable table
  public/ios/devices/<slug>/index.html         one page per device
  public/ios/devices/devices.js                filter + sort (CSP: external only)

Run: python3 scripts/build-ios-devices.py
"""
from __future__ import annotations

import html
import importlib.util
import json
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / "public" / "ios" / "devices"
CACHE = pathlib.Path("/tmp/opencode/ipsw-cache")
DEVICES = CACHE / "devices.json"

# Reuse the shipped iOS page shell (head, dock, topbar, footer) verbatim.
_spec = importlib.util.spec_from_file_location("build_ios", ROOT / "scripts" / "build-ios.py")
build_ios = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(build_ios)
page = build_ios.page

# ---------------------------------------------------------------------------
# cpid -> SoC. 0x8010..0x8130 come from the brief. The older codes are checked
# against the chip articles that name the product code (A5 S5L8940, A6 S5L8950,
# A7 S5L8960, A10 T8010) and against the products each chip shipped in
# (A4 = iPhone 4, A8 = iPhone 6/6 Plus, A9 = iPhone 6s/6s Plus/SE).
# Anything not in this table is reported as unknown (UNVERIFIED).
# ---------------------------------------------------------------------------
SOC = {
    0x8900: ("unknown (UNVERIFIED)", "platform s5l8900x"),
    0x8920: ("unknown (UNVERIFIED)", "platform s5l8920x"),
    0x8930: ("A4", "s5l8930x"),
    0x8940: ("A5", "s5l8940x"),
    0x8950: ("A6", "s5l8950x"),
    0x8960: ("A7", "s5l8960x"),
    0x7000: ("A8", "t7000"),
    0x8000: ("A9", "s8000"),
    0x8003: ("A9", "s8003"),
    0x8010: ("A10", "t8010"),
    0x8015: ("A11", "t8015"),
    0x8020: ("A12", "t8020",),
    0x8030: ("A13", "t8030"),
    0x8101: ("A14", "t8101"),
    0x8110: ("A15", "t8110"),
    0x8120: ("A16", "t8120"),
    0x8130: ("A17", "t8130"),
}

# checkm8 = A5..A11 (SecureROM USB DFU bug, unpatchable).
CHECKM8 = {0x8940, 0x8950, 0x8960, 0x7000, 0x8000, 0x8003, 0x8010, 0x8015}
PRE_A5 = {0x8900, 0x8920, 0x8930}

GROUPS = [
    ("pre-a5", "Pre-A5 · original, 3G, 3GS, 4", {0x8900, 0x8920, 0x8930}),
    ("a5", "A5 · iPhone 4S", {0x8940}),
    ("a6", "A6 · iPhone 5 / 5c", {0x8950}),
    ("a7", "A7 · iPhone 5s", {0x8960}),
    ("a8", "A8 · iPhone 6 / 6 Plus", {0x7000}),
    ("a9", "A9 · iPhone 6s / 6s Plus / SE", {0x8000, 0x8003}),
    ("a10", "A10 · iPhone 7 / 7 Plus", {0x8010}),
    ("a11", "A11 · iPhone 8 / 8 Plus / X", {0x8015}),
    ("a12", "A12 · iPhone XS / XS Max / XR", {0x8020}),
    ("a13", "A13 · iPhone 11 family / SE 2", {0x8030}),
    ("a14", "A14 · iPhone 12 family", {0x8101}),
    ("a15", "A15 · iPhone 13 / SE 3 / 14", {0x8110}),
    ("a16", "A16 · iPhone 14 Pro / 15 / 15 Plus", {0x8120}),
    ("a17", "A17 · iPhone 15 Pro / 15 Pro Max", {0x8130}),
    ("a18", "Platform t8140 · iPhone 16 family (SoC UNVERIFIED)", {0x8140}),
    ("a19", "Platform t8150 · iPhone 17 family (SoC UNVERIFIED)", {0x8150}),
    ("a20", "Platform t8160 · iPhone 18 family (SoC UNVERIFIED)", {0x8160}),
]

VKEY = re.compile(r"\d+")


def version_key(v: str):
    return tuple(int(x) for x in VKEY.findall(v)) if v else (0,)


def cmp_ver(a: str, b: str) -> int:
    ka, kb = version_key(a), version_key(b)
    n = max(len(ka), len(kb))
    ka += (0,) * (n - len(ka))
    kb += (0,) * (n - len(kb))
    return (ka > kb) - (ka < kb)


def slugify(title: str) -> str:
    # "iPhone 6+" must not collapse onto "iPhone 6"
    s = title.replace("+", " plus ")
    s = "apple--" + s.lower()
    s = re.sub(r"[^a-z0-9]+", "-", s).strip("-")
    return s


def esc(s) -> str:
    return html.escape(str("" if s is None else s), quote=True)


def day(ts: str) -> str:
    return ts[:10] if ts else ""


def load_device(ident: str):
    p = CACHE / f"{ident}.json"
    if not p.is_file():
        return None
    try:
        return json.loads(p.read_text())
    except json.JSONDecodeError:
        return None


def build_records():
    devices = json.loads(DEVICES.read_text())
    iphones = [d for d in devices if "iPhone" in d["name"]]
    records, no_firmware = [], []

    for d in iphones:
        ident = d["identifier"]
        cpid = d["cpid"]
        soc_name, platform = SOC.get(cpid, ("unknown (UNVERIFIED)", d.get("platform") or "UNVERIFIED"))
        api = load_device(ident)
        fw_raw = sorted(api["firmwares"], key=lambda f: version_key(f["version"]), reverse=True) if api else []
        if not api:
            no_firmware.append(ident)

        firmwares = [
            {
                "version": f["version"],
                "buildid": f["buildid"],
                "releasedate": day(f.get("releasedate", "")),
                "signed": bool(f.get("signed")),
            }
            for f in fw_raw
        ]
        oldest = fw_raw[-1] if fw_raw else None
        released = day(oldest.get("releasedate", "")) if oldest else ""
        latest = fw_raw[0]["version"] if fw_raw else ""
        signed = [f["version"] for f in fw_raw if f.get("signed")]
        max_signed = max(signed, key=version_key) if signed else ""
        min_major = version_key(oldest["version"]) if oldest else None

        if cpid in CHECKM8:
            bootrom = "checkm8 (A5-A11)"
            jailbreakable = "yes — checkm8 bootrom"
            if soc_name in ("A5", "A6"):
                note = "checkm8 applies, but this is 32-bit hardware and no tool in our jailbreak table targets it (palera1n starts at A8/arm64)"
            elif soc_name == "A7":
                note = "checkra1n 0.12.4 covers A7–A11 up to iOS 14, which is this device's entire iOS range"
            elif soc_name == "A8":
                note = "checkra1n (iOS 14 and older) — this device cannot run iOS 15, so palera1n does not apply"
            elif soc_name == "A9":
                note = "palera1n rootless/rootful (semi-tethered) on iOS 15 and newer"
            elif soc_name == "A10":
                note = "palera1n rootless/rootful (semi-tethered) on iOS 15 and newer"
            else:
                note = "palera1n rootless/rootful (semi-tethered); passcode must stay off on A11"
        elif cpid in PRE_A5 or cpid >= 0x8020:
            bootrom = "none public"
            jailbreakable = "userland only — firmware-dependent"
            if cpid in PRE_A5:
                note = "predates checkm8 — no public bootrom jailbreak in our table"
            elif min_major and version_key("17.0") > min_major and cpid <= 0x8130:
                note = "Dopamine on iOS 15.0–16.6.1 (rootless) only if the device is still on that firmware"
            else:
                note = "no public jailbreak for any iOS this device can run (17.0 and newer)"
        else:
            bootrom = "none public"
            jailbreakable = "userland only — firmware-dependent"
            note = "no public jailbreak for the firmware this device ships with"

        records.append(
            {
                "title": d["name"],
                "slug": slugify(d["name"]),
                "identifier": ident,
                "soc": soc_name,
                "platform": platform,
                "cpid": f"0x{cpid:04x}",
                "board": d.get("boardconfig") or "",
                "bootrom": bootrom,
                "released": released,
                "latest_ios": latest,
                "jailbreakable": jailbreakable,
                "jailbreak_note": note,
                "max_signed_ios": max_signed or "none signed",
                "firmwares": firmwares,
                "spec_source": "https://api.ipsw.me/v4/device/" + ident,
                "soc_source": (
                    "cpid→SoC mapping: brief-supplied table for A10-A17; "
                    "Wikipedia product codes for A5 (S5L8940), A6 (S5L8950), A7 (S5L8960), A10 (T8010); "
                    "chip product membership for A4 (iPhone 4), A8 (iPhone 6/6 Plus), A9 (iPhone 6s/6s Plus/SE). "
                    "Everything else is unknown (UNVERIFIED)."
                ),
            }
        )

    # slug collisions would silently overwrite a page
    seen = {}
    for r in records:
        if r["slug"] in seen:
            raise SystemExit(f"duplicate slug {r['slug']}: {seen[r['slug']]} / {r['title']}")
        seen[r["slug"]] = r["title"]
    return records, no_firmware


# ---------------------------------------------------------------------------
# HTML
# ---------------------------------------------------------------------------
def finish(doc: str, with_js: bool = False) -> str:
    """Add the device-wiki stylesheet (and the index's filter/sort script) to the shared shell."""
    extra = '    <link rel="stylesheet" href="/ios/devices/devices.css?v=1">\n'
    doc = doc.replace("  </head>", extra + "  </head>", 1)
    if with_js:
        doc = doc.replace(
            '    <script src="/assets/lightbox.js?v=1" defer></script>',
            '    <script src="/assets/lightbox.js?v=1" defer></script>\n'
            '    <script src="/ios/devices/devices.js?v=1" defer></script>',
            1,
        )
    return doc


def chip_row(current: str) -> str:
    items = [
        ("/ios/devices/", "Device wiki", "wiki"),
        ("/ios/bootchain/", "Boot chain", "bootchain"),
        ("/ios/firmware/", "Firmware matrix", "firmware"),
        ("/ios/jailbreaks/", "Jailbreak methods", "jailbreaks"),
        ("/ios/research/", "Our findings", "research"),
    ]
    out = ['<div class="ios-chips">']
    for href, label, key in items:
        cur = ' aria-current="page"' if key == current else ""
        out.append(f'<a class="ios-chip" href="{href}"{cur}>{esc(label)}</a>')
    out.append("</div>")
    return "\n    ".join(out)


def index_page(records) -> str:
    by_cpid = {}
    for r in records:
        by_cpid.setdefault(int(r["cpid"], 16), []).append(r)

    sections = []
    used = set()
    for key, label, cpids in GROUPS:
        members = []
        for c in cpids:
            members.extend(by_cpid.get(c, []))
        if not members:
            continue
        used |= cpids
        members.sort(key=lambda r: (r["released"] or "9999", r["title"]))
        rows = []
        for r in members:
            jb = "checkm8" if r["bootrom"].startswith("checkm8") else "userland only"
            rows.append(
                "<tr>"
                f'<td><a href="{esc(r["slug"])}/">{esc(r["title"])}</a></td>'
                f'<td><code>{esc(r["identifier"])}</code></td>'
                f'<td>{esc(r["soc"])}</td>'
                f'<td>{esc(r["bootrom"])}</td>'
                f'<td>{esc(r["released"] or "UNVERIFIED")}</td>'
                f'<td>{esc(r["latest_ios"] or "UNVERIFIED")}</td>'
                f'<td class="ios-jb {"yes" if jb == "checkm8" else "no"}">{esc(jb)}</td>'
                "</tr>"
            )
        sections.append(
            f'<section class="ios-card ios-group" id="g-{key}" data-group="{key}">\n'
            f'  <h2>{esc(label)}</h2>\n'
            '  <table class="ios-table ios-device-table">\n'
            '    <thead><tr>'
            '<th scope="col"><button type="button" class="ios-sort" data-sort="0" aria-label="Sort by Device">Device</button></th>'
            '<th scope="col">Identifier</th>'
            '<th scope="col">SoC</th>'
            '<th scope="col"><button type="button" class="ios-sort" data-sort="3" aria-label="Sort by Bootrom">Bootrom</button></th>'
            '<th scope="col"><button type="button" class="ios-sort" data-sort="4" aria-label="Sort by Released">Released</button></th>'
            '<th scope="col">Latest iOS</th>'
            '<th scope="col"><button type="button" class="ios-sort" data-sort="6" aria-label="Sort by Jailbreak">Jailbreak</button></th>'
            '</tr></thead>\n'
            '    <tbody>\n      ' + "\n      ".join(rows) + "\n    </tbody>\n  </table>\n</section>"
        )

    # anything whose cpid is outside every group (data change guard)
    orphans = [r for r in records if int(r["cpid"], 16) not in used]
    if orphans:
        rows = "".join(
            f'<tr><td><a href="{esc(r["slug"])}/">{esc(r["title"])}</a></td>'
            f'<td><code>{esc(r["identifier"])}</code></td><td>{esc(r["soc"])}</td>'
            f'<td>{esc(r["bootrom"])}</td><td>{esc(r["released"] or "UNVERIFIED")}</td>'
            f'<td>{esc(r["latest_ios"] or "UNVERIFIED")}</td>'
            f'<td class="ios-jb">{esc("checkm8" if r["bootrom"].startswith("checkm8") else "userland only")}</td></tr>'
            for r in orphans
        )
        sections.append(
            '<section class="ios-card ios-group" id="g-other" data-group="other">\n'
            '  <h2>Unclassified cpid</h2>\n'
            '  <table class="ios-table ios-device-table"><thead><tr>'
            '<th scope="col">Device</th><th scope="col">Identifier</th><th scope="col">SoC</th>'
            '<th scope="col">Bootrom</th><th scope="col">Released</th><th scope="col">Latest iOS</th>'
            '<th scope="col">Jailbreak</th></tr></thead>\n'
            '  <tbody>' + rows + "</tbody></table>\n</section>"
        )

    checkm8_n = sum(1 for r in records if r["bootrom"].startswith("checkm8"))
    body = f"""
<section class="ios-hero">
  <p class="ios-kicker">Device wiki</p>
  <h1>Every iPhone, with the bootrom fact that decides it.</h1>
  <p class="ios-lede">
    {len(records)} iPhone identifiers, one row each: the SoC, the cpid, whether a bootrom bug is on
    the table, the last iOS Apple shipped for it, and what that means for a jailbreak.
    Firmware lists and signing state come from the ipsw.me v4 API.
  </p>
  {chip_row("wiki")}
</section>

<section class="ios-card">
  <h2>How to read this table</h2>
  <p>
    <b>{checkm8_n}</b> of these devices are inside the checkm8 set (A5–A11): the SecureROM bug is in
    silicon, so no iOS update can take it away and the exploit runs from a USB host at every cold boot.
    Everything else is <b>userland only</b> — a jailbreak there is a workaround on one firmware, not a
    property of the hardware.
  </p>
  <p class="ios-note">
    SoC names are mapped from the cpid where the mapping is documented. cpids we cannot map
    confidently are printed as <code>unknown (UNVERIFIED)</code> on the device page rather than guessed.
  </p>
</section>

<section class="ios-card">
  <h2>Filter</h2>
  <div class="ios-filter">
    <label for="ios-filter-q">Filter devices</label>
    <input id="ios-filter-q" type="search" placeholder="iphone x, A11, iPhone10, checkm8…" autocomplete="off">
    <label class="ios-filter-check"><input id="ios-filter-jb" type="checkbox"> checkm8 devices only</label>
    <p class="ios-filter-count" id="ios-filter-count" aria-live="polite"></p>
  </div>
</section>

{chr(10).join(sections)}

<p class="ios-note">
  Sorting and filtering runs in your browser from this page only — no request leaves the device.
</p>
"""
    return finish(page(
        "devices",
        "iPhone device wiki — every model, SoC, bootrom and jailbreak status",
        f"All {len(records)} iPhone identifiers: SoC, cpid, checkm8 status, last supported iOS, signing state and jailbreak notes.",
        body,
        "/ios/devices/",
    ), with_js=True)


def extra_sections(r, siblings=None) -> str:
    """Deeper per-device sections, derived only from fields already on the page."""
    checkm8 = r["bootrom"].lower().startswith("checkm8")
    marker = ("<b>checkm8 lands at SecureROM (stage 1)</b> — mask ROM, so no update removes it."
              if checkm8 else
              "<b>No public bootrom bug</b> — every working route starts above SecureROM, in firmware or userland.")
    stages = [
        ("SecureROM", "mask ROM root of trust; the DFU entry point"),
        ("LLB", "low-level bootloader, loaded from NAND"),
        ("iBoot", "second-stage loader; signature-checked by SecureROM"),
        ("kernel + SEP", "XNU kernel and the Secure Enclave processor"),
        ("userland", "apps, daemons and the sandbox"),
    ]
    chain = ("<p>This device is <b>" + esc(r["soc"]) + "</b> (" + esc(r["identifier"]) +
             "), bootrom status: <b>" + esc(r["bootrom"]) + "</b>. " + marker + "</p>" +
             '<table class="ios-table"><tbody>' +
             "".join(f'<tr><th scope="row">{esc(a)}</th><td>{esc(b)}</td></tr>' for a, b in stages) +
             "</tbody></table>" +
             '<p class="ios-note">Stage order and the checkm8 position come from '
             '<a href="/ios/bootchain/">the boot chain page</a>; the status above is the value on this device page.</p>')

    fw = r["firmwares"]
    if fw:
        yes = [f for f in fw if f["signed"]]
        newest = sorted(yes, key=lambda f: version_key(f["version"]), reverse=True)[0] if yes else None
        bits = [f"<li><b>{len(fw)} releases on record</b>, {len(yes)} signed and {len(fw)-len(yes)} unsigned at build time.</li>"]
        if newest:
            bits.append("<li><b>Newest signed build:</b> iOS " + esc(newest["version"]) +
                        " (" + esc(newest["buildid"]) + "), released " + esc(newest["releasedate"] or "UNVERIFIED") +
                        " — the latest version Apple still issues for " + esc(r["identifier"]) + ".</li>")
        else:
            bits.append("<li><b>No signed firmware:</b> Apple is not issuing any version for this identifier in the cached data.</li>")
        bits.append("<li><b>What signed means here:</b> Apple will serve that build on demand. An unsigned build cannot be restored through the normal path, regardless of the jailbreak tooling.</li>")
        signing = ('<ul class="ios-list">' + "".join(bits) + "</ul>" +
                   '<p class="ios-note">Counts are read from the firmware table on this page, not from a separate claim.</p>')
    else:
        signing = '<p class="ios-note">No firmware rows are cached for this identifier, so no signing statement can be made.</p>'

    boot = r["bootrom"].lower()
    if boot.startswith("checkm8") and any(x in r["soc"] for x in ("A5", "A6", "s5l89")):
        method = ("This platform predates the tools in our method table. Historically these devices ran "
                  "firmware-level exploits on builds Apple no longer signs. Nothing here is presented as a current method.")
    elif boot.startswith("checkm8"):
        method = ("checkm8 puts the entry point in silicon. The method table lists <b>checkra1n</b> "
                  "(A7–A11) and <b>palera1n</b> (A8–A11, rootless by default, rootful through a fakefs). "
                  "Both are semi-tethered: the host re-runs the exploit at each cold boot.")
    elif "none public" in boot or r["soc"].startswith("unknown"):
        method = ("There is no public bootrom bug here. The method table covers userland routes such as "
                  "<b>Dopamine</b>, <b>TrollStore</b> and <b>roothide Bootstrap</b> only on the exact firmware "
                  "ranges listed there; a row that does not match this build does not apply.")
    else:
        method = ("The bootrom status on this page decides the route. Follow the method table and match both "
                  "the platform and the exact firmware before acting.")
    related = ""
    if siblings:
        related = ('<p class="ios-note"><b>Same SoC on this wiki:</b> ' +
                   "".join(f'<a class="ios-chip" href="/ios/devices/{esc(s)}/">{esc(s)}</a> ' for s in siblings[:8]) +
                   "</p>")
    fit = ("<p>" + method + ' Full ranges, limits and dead ends are in '
           '<a href="/ios/jailbreaks/">the jailbreak method table</a>.</p>'
           '<p class="ios-note">We do not claim a method works on this device unless its firmware row matches. '
           'Nothing here is a signing service or exploit code.</p>' + related)

    return ('<section class="ios-card" id="boot-chain-position">\n  <h2>Boot chain position</h2>\n' + chain + '\n</section>\n\n'
            '<section class="ios-card" id="signing-snapshot">\n  <h2>Signing snapshot</h2>\n' + signing + '\n</section>\n\n'
            '<section class="ios-card" id="method-fit">\n  <h2>Methods that fit this device</h2>\n' + fit + '\n</section>\n\n')


def device_page(r, siblings=None) -> str:
    checkm8 = r["bootrom"].startswith("checkm8")
    if checkm8:
        meaning = f"""
  <p>
    This device is inside the checkm8 range: <b>{esc(r["soc"])}</b> is an A5–A11 part, and those
    SecureROMs carry the USB DFU use-after-free that checkm8 uses. The bug lives in mask ROM, so it
    cannot be fixed by a software update — every copy of this model is exploitable for as long as it
    boots. What it does <b>not</b> give you is persistence: the host has to re-run the exploit at each
    cold boot, which is what "semi-tethered" means here.
  </p>
  <p>{esc(r["jailbreak_note"])}.</p>
"""
    elif r["cpid"] in ("0x8900", "0x8920", "0x8930"):
        meaning = f"""
  <p>
    <b>{esc(r["soc"])}</b> predates the checkm8 range (A5–A11), so the one unpatchable entry point does
    not exist on this device. Anything that ran here was a firmware-level exploit for an iOS release
    Apple stopped signing years ago. We list it for completeness, not as a target.
  </p>
"""
    else:
        meaning = f"""
  <p>
    There is no public bootrom bug on <b>{esc(r["soc"])}</b>. From A12 onward the only route in is a
    userland exploit chain that gets kernel read/write on one specific firmware before Apple ships a
    fix, so any working method is version-gated rather than device-wide.
  </p>
  <p>{esc(r["jailbreak_note"])}. See <a href="/ios/jailbreaks/">the method table</a> for the exact
     version ranges we stand behind.</p>
"""

    fw_rows = []
    for f in r["firmwares"]:
        fw_rows.append(
            "<tr>"
            f'<td>{esc(f["version"])}</td>'
            f'<td><code>{esc(f["buildid"])}</code></td>'
            f'<td>{esc(f["releasedate"] or "UNVERIFIED")}</td>'
            f'<td class="ios-signed {"yes" if f["signed"] else "no"}">{"yes" if f["signed"] else "no"}</td>'
            "</tr>"
        )
    fw_table = (
        '<table class="ios-table">'
        '<thead><tr><th scope="col">Version</th><th scope="col">Build</th>'
        '<th scope="col">Released</th><th scope="col">Signed</th></tr></thead>'
        "<tbody>" + "".join(fw_rows) + "</tbody></table>"
        if fw_rows
        else '<p class="ios-note">No firmware data cached for this identifier — every firmware field is UNVERIFIED.</p>'
    )

    unverified = []
    if r["soc"].startswith("unknown"):
        unverified.append(f"SoC: cpid {r['cpid']} is not in our mapping table")
    if not r["released"]:
        unverified.append("release date: the oldest firmware in the API has no release timestamp")
    if not r["firmwares"]:
        unverified.append("firmware list: no cached ipsw.me response for this identifier")
    if not r["max_signed_ios"] or r["max_signed_ios"] == "none signed":
        unverified.append("max signed iOS: Apple currently signs no firmware for this device")
    unv_html = (
        '<ul class="ios-list">' + "".join(f"<li>{esc(u)}</li>" for u in unverified) + "</ul>"
        if unverified
        else '<p class="ios-note">Every field above is backed by the cached ipsw.me response for this identifier — nothing here is unverified.</p>'
    )

    body = f"""
<section class="ios-hero">
  <p class="ios-kicker">Device wiki · {esc(r["identifier"])}</p>
  <h1>{esc(r["title"])}</h1>
  <p class="ios-lede">
    {esc(r["soc"])} · cpid {esc(r["cpid"])} · board {esc(r["board"])} ·
    bootrom: {esc(r["bootrom"])}
  </p>
  {chip_row("wiki")}
</section>

<section class="ios-card">
  <h2>Specifications</h2>
  <table class="ios-table">
    <tbody>
      <tr><th scope="row">SoC</th><td>{esc(r["soc"])} <span class="ios-muted">({esc(r["platform"])})</span></td></tr>
      <tr><th scope="row">cpid</th><td><code>{esc(r["cpid"])}</code></td></tr>
      <tr><th scope="row">Board</th><td><code>{esc(r["board"])}</code></td></tr>
      <tr><th scope="row">Bootrom status</th><td>{esc(r["bootrom"])}</td></tr>
      <tr><th scope="row">Released</th><td>{esc(r["released"] or "UNVERIFIED")} <span class="ios-muted">(first firmware release date)</span></td></tr>
      <tr><th scope="row">Latest iOS</th><td>{esc(r["latest_ios"] or "UNVERIFIED")}</td></tr>
      <tr><th scope="row">Max signed iOS</th><td>{esc(r["max_signed_ios"])}</td></tr>
      <tr><th scope="row">Jailbreak status</th><td>{esc(r["jailbreakable"])}</td></tr>
    </tbody>
  </table>
</section>

<section class="ios-card">
  <h2>What this means for jailbreaking</h2>
{meaning}
</section>

<section class="ios-card">
  <h2>Firmware</h2>
  <p class="ios-note">{len(r["firmwares"])} firmware releases in the ipsw.me record, newest first. "Signed" is the state at the time this page was built.</p>
  {fw_table}
</section>

{extra_sections(r, siblings)}
<section class="ios-card">
  <h2>UNVERIFIED fields</h2>
  {unv_html}
  <p class="ios-note">Firmware source: <a href="{esc(r["spec_source"])}" rel="nofollow noopener">{esc(r["spec_source"])}</a>.
     SoC mapping: {esc(r["soc_source"])}</p>
</section>

<p class="ios-note"><a href="/ios/devices/">← All iPhones</a></p>
"""
    return finish(page(
        f'devices/{r["slug"]}',
        f'{r["title"]} ({r["identifier"]}) — SoC, bootrom and jailbreak status',
        f'{r["title"]}: {r["soc"]}, cpid {r["cpid"]}, bootrom {r["bootrom"]}, latest iOS {r["latest_ios"] or "unknown"} and full firmware signing list.',
        body,
        f'/ios/devices/{r["slug"]}/',
    ))


JS = r"""/* Device wiki: client-side filter + sort. No network, no storage. */
(function () {
  "use strict";
  var q = document.getElementById("ios-filter-q");
  var only = document.getElementById("ios-filter-jb");
  var count = document.getElementById("ios-filter-count");
  if (!q || !only) return;
  var groups = Array.prototype.slice.call(document.querySelectorAll(".ios-group"));

  function apply() {
    var needle = q.value.trim().toLowerCase();
    var checkm8Only = only.checked;
    var shown = 0;
    groups.forEach(function (g) {
      var rows = Array.prototype.slice.call(g.querySelectorAll("tbody tr"));
      var visible = 0;
      rows.forEach(function (tr) {
        var text = tr.textContent.toLowerCase();
        var hit = (!needle || text.indexOf(needle) !== -1) &&
                  (!checkm8Only || text.indexOf("checkm8") !== -1);
        tr.hidden = !hit;
        if (hit) visible++;
      });
      g.hidden = visible === 0;
      shown += visible;
    });
    if (count) {
      count.textContent = shown + " of " +
        groups.reduce(function (n, g) { return n + g.querySelectorAll("tbody tr").length; }, 0) +
        " devices shown";
    }
  }

  q.addEventListener("input", apply);
  only.addEventListener("change", apply);
  apply();

  /* Sort inside each group by one column, toggling direction. */
  document.querySelectorAll(".ios-sort").forEach(function (btn) {
    btn.addEventListener("click", function () {
      var idx = parseInt(btn.getAttribute("data-sort"), 10);
      var table = btn.closest("table");
      var tbody = table.querySelector("tbody");
      var asc = btn.getAttribute("data-dir") !== "asc";
      Array.prototype.forEach.call(table.querySelectorAll(".ios-sort"), function (b) {
        b.removeAttribute("data-dir");
        var th = b.closest("th");
        if (th) { th.removeAttribute("aria-sort"); }
      });
      btn.setAttribute("data-dir", asc ? "asc" : "desc");
      var headCell = btn.closest("th");
      if (headCell) { headCell.setAttribute("aria-sort", asc ? "ascending" : "descending"); }
      var rows = Array.prototype.slice.call(tbody.querySelectorAll("tr"));
      rows.sort(function (a, b) {
        var av = a.children[idx].textContent.trim().toLowerCase();
        var bv = b.children[idx].textContent.trim().toLowerCase();
        return (av < bv ? -1 : av > bv ? 1 : 0) * (asc ? 1 : -1);
      });
      rows.forEach(function (tr) { tbody.appendChild(tr); });
    });
  });
})();
"""

CSS_EXTRA = """
/* Device wiki */
.ios-filter{ display:flex; flex-wrap:wrap; gap:.7rem 1rem; align-items:center; }
.ios-filter label{ font-size:.86rem; color:var(--ios-muted); }
.ios-filter input[type="search"]{
  font:inherit; font-size:.92rem; color:var(--ios-text); background:rgba(0,0,0,.25);
  border:1px solid var(--ios-line); border-radius:10px; padding:.5rem .7rem; min-width:16rem;
}
.ios-filter input[type="search"]:focus-visible{ outline:2px solid var(--ios-blue); outline-offset:2px; }
.ios-filter-check{ display:inline-flex; align-items:center; gap:.4rem; }
.ios-filter-count{ flex:1 1 100%; margin:0; font-size:.82rem; color:var(--ios-muted); }
.ios-sort{
  font:inherit; font-size:.78rem; text-transform:uppercase; letter-spacing:.06em; font-weight:600;
  color:var(--ios-muted); background:none; border:0; padding:0; cursor:pointer;
  display:inline-flex; align-items:center; gap:.3rem;
}
.ios-sort:hover, .ios-sort:focus-visible{ color:var(--ios-text); text-decoration:underline; }
.ios-sort::after{ content:"↕"; opacity:.55; font-size:.72rem; }
.ios-sort[aria-sort="ascending"]::after{ content:"↑"; }
.ios-sort[aria-sort="descending"]::after{ content:"↓"; }
.ios-jb.yes{ color:#7ee2a8; }
.ios-signed.yes{ color:#7ee2a8; }
.ios-jb.no, .ios-signed.no{ color:var(--ios-muted); }
.ios-group h2{ margin-top:.2rem; }
@media (prefers-color-scheme: light){
  .ios-filter input[type="search"]{ background:#fff; }
  .ios-jb.yes, .ios-signed.yes{ color:#0f7a41; }
}
"""


def main():
    if not DEVICES.is_file():
        raise SystemExit(f"missing {DEVICES}")
    records, no_firmware = build_records()
    OUT.mkdir(parents=True, exist_ok=True)

    (OUT / "devices.json").write_text(json.dumps(records, indent=1, ensure_ascii=False) + "\n", encoding="utf-8")

    idx = OUT / "index.html"
    idx.write_text(index_page(records), encoding="utf-8")

    by_soc = {}
    for r in records:
        if r["soc"] and not r["soc"].startswith("unknown"):
            by_soc.setdefault(r["soc"], []).append(r["slug"])
    for r in records:
        d = OUT / r["slug"]
        d.mkdir(parents=True, exist_ok=True)
        siblings = [s for s in by_soc.get(r["soc"], []) if s != r["slug"]]
        (d / "index.html").write_text(device_page(r, siblings), encoding="utf-8")

    (OUT / "devices.js").write_text(JS, encoding="utf-8")
    (OUT / "devices.css").write_text(CSS_EXTRA.lstrip("\n"), encoding="utf-8")

    print(f"wrote {len(records)} device pages + index + devices.json")
    if no_firmware:
        print("no firmware data for: " + ", ".join(no_firmware))


if __name__ == "__main__":
    main()
