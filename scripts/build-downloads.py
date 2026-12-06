#!/usr/bin/env python3
"""Generate /downloads/index.html from the single manifest (assets/versions.json).

Why this exists: the downloads page used to hardcode versions in four places
(manifest list, tool badges, download buttons, "what runs where" table) and they
drifted apart. Now versions, sizes, hashes and file names come from
versions.json only, and this script is the only thing that writes the page.

Run:  python3 scripts/build-downloads.py
"""
from __future__ import annotations

import hashlib
import html
import json
import pathlib
import time

ROOT = pathlib.Path(__file__).resolve().parent.parent
PUBLIC = ROOT / "public"
MANIFEST = PUBLIC / "assets" / "versions.json"


def asset_token(name):
    return hashlib.sha256((PUBLIC / "assets" / name).read_bytes()).hexdigest()[:8]
OUT = PUBLIC / "downloads" / "index.html"

R2 = "https://pub-02cbdca8b1e04b4f8c21121d88953e80.r2.dev"

# ---------------------------------------------------------------- copy deck
# Short, human pitches. Deep release notes live on /tools/<tool>/ and /#log.
COPY = {
    "unbolt-home": {
        "name": "Unbolt Home",
        "kind": "Android launcher",
        "pitch": "A One UI-style launcher with a configurable grid, dock, app drawer, folders and gestures, plus layout presets and backup.",
        "chips": ["layout presets", "fold-friendly", "backup &amp; restore"],
        "android": "Android 8+ (min SDK 26)",
        "licence": "GPL-3.0-or-later; upstream Launcher3 notices remain Apache-2.0",
        "shots": [
            ("/assets/shots/downloads/unbolt-home-1.jpg", "Unbolt Home · dashboard — one card per module"),
            ("/assets/shots/downloads/unbolt-home-2.jpg", "Unbolt Home · modules and settings"),
            ("/assets/shots/downloads/unbolt-home-3.jpg", "Unbolt Home · Appearance — presets and corner radius"),
            ("/assets/shots/downloads/unbolt-home-4.jpg", "Unbolt Home · Saved — save and reapply a look"),
        ],
        "features": [
            "Grid and dock are yours: choose rows, columns, icon size and dock count, or set the dock to zero and it stays empty.",
            "Six family presets, each with its own dark and light palette, plus per-display layout for folded and unfolded screens.",
            "Drawer sort and layout are set per screen, with aligned columns and folder labels.",
            "Widget stacking and Nova backup import, so an existing home screen is not lost.",
            "Hidden apps, notification dots, app pairs and backup/restore of the whole layout.",
            "Optional PolyQon sync: the launcher follows the same accent family as the rest of the tools."
        ],
    },
    "polyqon": {
        "name": "PolyQon",
        "kind": "Android app + Xposed module",
        "pitch": "Recolours One UI system elements, tunes animations and installs Samsung QMG boot animations — no custom ROM, no account.",
        "chips": ["starter looks", "try-on preview", "adaptive motion"],
        "android": "Android 9+ · full suite on Samsung One UI",
        "licence": "GPL-3.0",
        "shots": [
            ("/assets/shots/downloads/polyqon-1.jpg", "PolyQon · dashboard and the One UI 7 card"),
            ("/assets/shots/downloads/polyqon-2.jpg", "PolyQon · panels, lock screen and navigation"),
            ("/assets/shots/downloads/polyqon-3.jpg", "PolyQon · home, motion and boot modules"),
            ("/assets/shots/downloads/polyqon-4.jpg", "PolyQon · Appearance — themes, accent and corners"),
        ],
        "desktop_shot": "/assets/shots/downloads/polyqon-desktop-release.webp",
        "desktop_cap": "PolyQon desktop — the same look, driven over adb (first beta)",
        "features": [
        "Recolour One UI system elements through the system overlay engine — Material You plus Samsung sesl_* accents.",
        "Six mood presets, palettes, gradients and a harmony explorer, with a live preview before anything is applied.",
        "Motion tab: system animation scales, plus boot-animation installs as a systemless module (QMG packs on One UI).",
        "Boot animation status is honest: which pack is installed, whether it mounted, and the last boot check.",
        "Desktop link: the PolyQon desktop program drives the app over adb — tabs, toasts and the boot-animation actions.",
        "Repair: undo a theme, remove an overlay or put the tweaks config back, without a separate module."
    ],
    },
    "unbolt-hub": {
        "name": "Unbolt Hub",
        "kind": "Android app + desktop",
        "pitch": "The family control panel: device dashboard, tool launcher, update checks, accent sync and offline sensor toys.",
        "chips": ["device dashboard", "Pocket Lab", "adaptive motion"],
        "android": "Android 7+ · phone and tablet",
        "licence": "GPL-3.0",
        "shots": [
            ("/assets/shots/downloads/unbolt-hub-1.jpg", "Unbolt Hub · the site as the front page"),
            ("/assets/shots/downloads/unbolt-hub-2.jpg", "Unbolt Hub · Playground — offline sensor toys"),
            ("/assets/shots/downloads/unbolt-hub-3.jpg", "Unbolt Hub · Tools — phone apps and install state"),
            ("/assets/shots/downloads/unbolt-hub-4.jpg", "Unbolt Hub · Tools — desktop apps"),
        ],
        "desktop_shot": "/assets/shots/downloads/hub-desktop-release.webp",
        "desktop_cap": "Unbolt Hub desktop — the same dashboard at a keyboard (first beta)",
        "features": [
        "Device dashboard: model, build, security patch, kernel, SELinux and verified-boot state read straight off the phone.",
        "Battery health card: level, health, temperature, voltage, charge counter and cycle count.",
        "Playground: nine offline toys, including the tilt maze, gravity sandbox, Plasma and Sandbox — no network, no account.",
        "Tools: one-tap launch or install-to-phone for every app in the family, with per-app status.",
        "Updates: checks the published manifest and installs the matching APK over adb.",
        "The site, offline: sections, downloads and the device wiki all ship inside the app."
    ],
    },
    "unbolt-manager": {
        "name": "Unbolt Manager",
        "kind": "Android root manager",
        "pitch": "One place to manage Magisk, KernelSU, APatch and Xposed, with a Module Lab that screens zips before they install.",
        "chips": ["Module Lab", "temp root", "WebUI sandbox"],
        "android": "Android 8+ (min SDK 26) · phone",
        "licence": "GPL-3.0",
        "shots": [
            ("/assets/shots/downloads/unbolt-manager-1.jpg", "Unbolt Manager · Status — root health and modules"),
            ("/assets/shots/downloads/unbolt-manager-2.jpg", "Unbolt Manager · Modules — enable, remove, details"),
            ("/assets/shots/downloads/unbolt-manager-3.jpg", "Unbolt Manager · Xposed modules — repo and scope"),
            ("/assets/shots/downloads/unbolt-manager-4.jpg", "Unbolt Manager · Super — per-app root grants"),
        ],
        "shot_cap": "Unbolt Manager · status and modules",
        "features": [
        "Root health in one place: Magisk, KernelSU, KernelSU-Next, APatch and Kitsune, with Zygisk and verified-boot checks.",
        "Module Lab screens a module zip before it installs and verifies the result after the reboot.",
        "LSPosed integration with scope writes, plus superuser and DenyList management.",
        "Store: load a module catalog from a URL you choose; nothing is bundled and nothing loads by itself.",
        "Temp-root chain for supported Samsung builds, gated step by step.",
        "App Control, a WebUI sandbox and a full activity log."
    ],
    },
    "unbolt-dev": {
        "name": "Unbolt Dev",
        "kind": "Android dev toolkit",
        "pitch": "Builder lab for suite icons, widgets, workspaces and themes. Beta.",
        "chips": ["icons", "widgets", "themes"],
        "android": "Android 11+ (min SDK 31)",
        "licence": "GPL-3.0-or-later",
        "features": [
        "Build and preview suite icons, widgets, workspaces and themes.",
        "Author and export theme packs for PolyQon and Unbolt Home.",
        "Beta: internal builder lab, published for authorised nodes."
    ],
    },
    "unpaq": {
        "name": "Unpaq",
        "kind": "Android unpacker",
        "pitch": "Unpack and patch One UI packages without a full decompile.",
        "chips": ["unpack", "patch", "one ui"],
        "android": "Android 8+ (min SDK 26)",
        "licence": "GPL-3.0-or-later",
        "features": [
        "Unpack One UI APKs and resources for inspection.",
        "Patch and repack with signature verification.",
        "Ships with the family certificate; verify with apksigner."
    ],
    },
    "rootforge": {
        "name": "RootForge",
        "kind": "Desktop · Linux and Windows",
        "pitch": "Reads the connected phone's build and kernel, ranks the rooting routes that fit it, and fetches the matching files.",
        "chips": ["device-matched matrix", "unlock wizard", "GUI + CLI"],
        "android": "works on the phone through adb",
        "licence": "GPL-3.0",
        "shot": "/assets/shots/rootforge-home.webp",
        "shot_full": "/assets/shots/rootforge-home-full.webp",
        "shot_cap": "RootForge · overview",
        "desktop_shot": "/assets/shots/downloads/rootforge-desktop-release.webp",
        "desktop_cap": "RootForge desktop — root routes, modules and firmware (first beta)",
        "more": [("/#log", "What's new")],
    },
    "orbit": {
        "name": "Orbit",
        "kind": "Desktop · Linux and Windows",
        "pitch": "Downloads Samsung FUS firmware and extracts single partitions, without an account and without a browser dance.",
        "chips": ["FUS direct", "per-partition", "GUI + CLI"],
        "android": "—",
        "licence": "GPL-3.0",
        "shot": "/assets/shots/orbit-gui.webp",
        "shot_full": "/assets/shots/orbit-gui-full.webp",
        "shot_cap": "Orbit · desktop GUI",
        "more": [("/tools/orbit/", "Docs &amp; credits")],
    },
}

ORDER_ANDROID = ["unbolt-home", "polyqon", "unbolt-hub", "unbolt-manager", "unbolt-dev", "unpaq"]
ORDER_DESKTOP = ["rootforge", "orbit"]

ICON = {
    "android": '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 10a5 5 0 0 1 10 0v7a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2z"/><path d="M9 6 7.7 3.4M15 6l1.3-2.6M10 13.5h.01M14 13.5h.01"/></svg>',
    "linux": '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="3"/><path d="m7 9 3 3-3 3M12.5 15H17"/></svg>',
    "windows": '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="8" height="8" rx="1"/><rect x="13" y="3" width="8" height="8" rx="1"/><rect x="3" y="13" width="8" height="8" rx="1"/><rect x="13" y="13" width="8" height="8" rx="1"/></svg>',
}


def human(size: int | None) -> str:
    if not size:
        return "—"
    n = float(size)
    for unit in ("B", "KB", "MB", "GB"):
        if n < 1024 or unit == "GB":
            return f"{n:.1f} {unit}".replace(".0 ", " ")
        n /= 1024
    return f"{size} B"


def label_for(key: str, version: str) -> str:
    return f"{version}"


def buttons(key: str, tool: dict, copy: dict) -> tuple[str, list[tuple[str, str]]]:
    """Return (html, artifacts) — one button per platform, version on the button."""
    out = []
    artifacts = []
    apk = tool.get("apk")
    deb = tool.get("deb")
    exe = tool.get("exe")
    apk_v = tool.get("apkVersion") or tool.get("version")
    dsk_v = tool.get("desktopVersion") or tool.get("version")

    if apk:
        out.append(
            f'<a class="btn dl-os" href="{apk}" download>'
            f'{ICON["android"]}<span>Android</span><b>v{html.escape(str(apk_v))}</b></a>'
        )
        artifacts.append((apk.rsplit("/", 1)[-1], tool.get("apkSize"), tool.get("apkSha256")))
    if deb:
        out.append(
            f'<a class="btn ghost dl-os" href="{deb}" download>'
            f'{ICON["linux"]}<span>Linux .deb</span><b>v{html.escape(str(dsk_v))}</b></a>'
        )
        artifacts.append((deb.rsplit("/", 1)[-1], tool.get("debSize"), tool.get("debSha256")))
    if exe:
        name = exe.rsplit("/", 1)[-1]
        out.append(
            f'<a class="btn ghost dl-os" href="{exe}">'
            f'{ICON["windows"]}<span>Windows .exe</span></a>'
        )
        artifacts.append((name, tool.get("exeSize"), tool.get("exeSha256")))

    # Xposed module ships as its own artifact for PolyQon
    if key == "polyqon":
        x = MANIFEST_TOOLS.get("polyqon-xposed", {})
        if x.get("apk"):
            out.append(
                f'<a class="btn ghost dl-os" href="{x["apk"]}" download>{ICON["android"]}'
                f'<span>Xposed module</span><b>v{html.escape(str(x.get("apkVersion") or x.get("version")))}</b></a>'
            )
            artifacts.append((x["apk"].rsplit("/", 1)[-1], x.get("apkSize"), x.get("apkSha256")))
    return "".join(out), artifacts


def verify_block(artifacts: list[tuple[str, int | None, str | None]]) -> str:
    if not artifacts:
        return ""
    rows = []
    for name, size, sha in artifacts:
        if not sha:
            continue
        rows.append(
            '<div><dt>' + html.escape(name) + "</dt>"
            f"<dd><code>{html.escape(sha)}</code>"
            f'<span class="dl-vsize">{human(size)}</span></dd></div>'
        )
    if not rows:
        return ""
    return (
        '<details class="dl-verify"><summary>Verify this download</summary>'
        '<p class="muted small">Compare with the file you got. Nothing is uploaded.</p>'
        '<dl class="dl-meta dl-hashes">' + "".join(rows) + "</dl>"
        '<p class="muted small">Linux <code>sha256sum file</code> · Windows '
        '<code>certutil -hashfile file SHA256</code> · macOS <code>shasum -a 256 file</code>. '
        'All hashes: <a href="/downloads/SHA256SUMS.txt">SHA256SUMS.txt</a>.</p>'
        "</details>"
    )


def card(key: str, featured: bool = False) -> str:
    tool = MANIFEST_TOOLS[key]
    copy = COPY[key]
    b, artifacts = buttons(key, tool, copy)
    chips = "".join(f"<li>{c}</li>" for c in copy["chips"])
    # One small mark above the shots on every card (owner, 2026-11-22).
    MARKS = {
        "unbolt-home": '<path d="M4 11 12 4l8 7v8.5a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 19.5z"/>'
                       '<path d="M13.2 8.5h-2.6l-1.4 3.6h1.7l-.9 3.9 3.6-4.8h-1.8z" fill="currentColor" stroke="none"/>',
        "polyqon": '<circle cx="11" cy="11" r="6.2"/>'
                   '<path d="m15.6 15.6 4.4 4.4"/>',
        "unbolt-hub": '<path d="M13.4 3 6 13.6h4.6L9.2 21 17 10.2h-4.7z" fill="currentColor" stroke="none"/>',
        "unbolt-manager": '<path d="M12 3l7 3v5c0 4.5-3 7.8-7 9-4-1.2-7-4.5-7-9V6z"/>'
                          '<path d="m9 11.5 2 2 4-4"/>',
        "rootforge": '<path d="M4 7h16M7 7v6a5 5 0 0 0 10 0V7"/><path d="M12 18v3"/>',
        "orbit": '<circle cx="12" cy="12" r="4"/>'
                 '<ellipse cx="12" cy="12" rx="9.5" ry="4.4" transform="rotate(-24 12 12)"/>',
    }
    mark = ""
    if key in MARKS:
        mark = (f'<div class="dl-card-mark" aria-hidden="true">'
                f'<svg viewBox="0 0 24 24">{MARKS[key]}</svg></div>')
    shot = ""
    if copy.get("shot"):
        shot = (
            f'<a class="dl-shot-frame tool-shot-link" href="{copy["shot"]}"'
            f' data-full="{copy.get("shot_full") or copy["shot"]}"'
            f' data-cap="{html.escape(copy["name"])} — click to enlarge">'
            f'<img src="{copy["shot"]}" alt="{html.escape(copy["name"])} screenshot" '
            'width="540" height="960" loading="lazy"><span class="dl-zoom">enlarge</span></a>'
        )
        if copy.get("shot_cap"):
            shot += f'<p class="dl-shot-cap">{copy["shot_cap"]}</p>'
    _slug = {"unbolt-home": "home", "unbolt-hub": "hub", "unbolt-manager": "manager",
             "polyqon": "polyqon", "polyqon-xposed": "module", "rootforge": "rootforge",
             "orbit": "orbit"}.get(key, key)
    more = "".join(f'<a class="dl-more" href="{h}">{t} →</a>' for h, t in copy.get("more", []))
    _tool = MANIFEST_TOOLS.get(key, {})
    _plats = []
    if _tool.get("apk"): _plats.append("android")
    if _tool.get("deb"): _plats.append("linux")
    if _tool.get("exe"): _plats.append("windows")
    if key == "polyqon" and MANIFEST_TOOLS.get("polyqon-xposed", {}).get("apk"): _plats.append("android")
    _plat_attr = " ".join(_plats)
    head = f'''
            <div class="dl-card-head">
              <h3 class="dl-name">{copy["name"]}</h3>
            </div>
            <p class="dl-kind">{copy["kind"]}</p>{mark}'''
    companion = ""
    if key == "polyqon" and "polyqon-xposed" in MANIFEST_TOOLS:
        x = MANIFEST_TOOLS["polyqon-xposed"]
        companion = (
            '<div class="dl-companion">'
            '<p class="dl-companion-title">Ships with PolyQon: the Xposed module</p>'
            '<p class="dl-companion-body">Optional add-on for the parts overlays cannot reach — '
            'status-bar clock, battery and Quick Settings styling. It needs LSPosed (or Vector) '
            'and does nothing on its own.</p>'
            f'<a class="dl-companion-link" href="{x["apk"]}" download>'
            f'PolyQon Xposed {x["apkVersion"]} · {x["apkSize"]//1024} KB'
            '</a>'
            f'<code class="dl-companion-hash">{x["apkSha256"]}</code>'
            '</div>'
        )

    # Real release text, not the copy deck: the manifest's notes are the summary and
    # whatsNew are the shipped changes (owner, 2026-11-21 — "actual summaries and info").
    lead = tool.get("notes") or copy["pitch"]
    bullets = tool.get("whatsNew") or copy.get("features") or []
    features = ""
    if bullets:
        features = ('<ul class="dl-features">'
                    + "".join(f"<li>{html.escape(b)}</li>" for b in bullets) + "</ul>")
    body = f'''
            <p class="dl-lead">{html.escape(lead)}</p>
            <ul class="dl-chips">{chips}</ul>
            {features}
            {companion}
            <div class="dl-cta">{b}{more}</div>
            {verify_block(artifacts)}
            <p class="dl-fineprint">{copy["android"]} · {copy["licence"]}</p>'''

    def frame(path, label):
        return (
            f'<a class="dl-shot-frame tool-shot-link" href="{path}"'
            f' data-full="{path}" data-cap="{html.escape(label)}">'
            f'<img src="{path}" alt="{html.escape(label)}" width="540" height="628"'
            ' loading="lazy"><span class="dl-zoom">enlarge</span></a>'
        )

    shot_html = ""
    if copy.get("shots"):
        shot_html = ('<div class="dl-shots">'
                     + "".join(frame(src, cap) for src, cap in copy["shots"])
                     + "</div>")
    elif copy.get("shot") and copy.get("shot2"):
        shot_html = ('<div class="dl-shots">'
                     + frame(copy["shot"], copy["name"] + " screenshot 1")
                     + frame(copy["shot2"], copy["name"] + " screenshot 2")
                     + "</div>")
    elif copy.get("shot"):
        shot_html = (
            f'<a class="dl-shot-frame tool-shot-link" href="{copy["shot"]}"'
            f' data-full="{copy.get("shot_full") or copy["shot"]}"'
            f' data-cap="{html.escape(copy["name"])} — click to enlarge">'
            f'<img src="{copy["shot"]}" alt="{html.escape(copy["name"])} screenshot" '
            'width="540" height="960" loading="lazy"><span class="dl-zoom">enlarge</span></a>'
        )

    if copy.get("desktop_shot"):
        shot_html += (
            f'<a class="dl-shot-frame dl-shot--desktop tool-shot-link" href="{copy["desktop_shot"]}"'
            f' data-full="{copy["desktop_shot"]}" data-cap="{html.escape(copy.get("desktop_cap", "Desktop"))}">'
            f'<img src="{copy["desktop_shot"]}" alt="{html.escape(copy.get("desktop_cap", "Desktop"))}"'
            ' width="1200" height="750" loading="lazy"><span class="dl-zoom">enlarge</span></a>'
        )

    if featured:
        return f'''
          <article class="dl-card dl-feature dl-card--{key.replace('unbolt-', '')}" data-platforms="{_plat_attr}">
            <div class="dl-feature-copy">{head}{body}</div>
            <div class="dl-feature-shot-wrap">{shot_html}
              <p class="dl-shot-cap">{copy.get("shot_cap", "")}</p>
            </div>
          </article>'''
    return f'''
          <article class="dl-card dl-card--{key.replace('unbolt-', '')}" data-platforms="{_plat_attr}">
            {head}
            {shot_html}
            {body}
          </article>'''


MANIFEST_TOOLS: dict = {}



# The checked-in page carries two hand-maintained sections that this generator does not
# reproduce — the "Unbolt 1" release block and the "Tested on" table. The 2026-11-20 guard
# simply refused to run while they were present, which let the page drift three releases
# behind the manifest (Home 0.21.41-debug, Manager 1.1.47, PolyQon 0.9.306 — three dead
# links). Since 2026-11-21 the blocks are lifted out of the existing page and re-injected
# at fixed anchors, so a regeneration updates every generated figure and keeps the copy.
_existing = OUT.read_text() if OUT.exists() else ""


def _hand_block(marker: str) -> str:
    """Return the whole <section> containing `marker`, or '' when it is absent."""
    hit = _existing.find(marker)
    if hit < 0:
        return ""
    tag = _existing.rfind("<section", 0, hit)
    if tag < 0:
        return ""
    start = _existing.rfind("\n", 0, tag) + 1
    end = _existing.find("\n      </section>", tag)
    if end < 0:
        return ""
    return _existing[start:end + len("\n      </section>")]


HAND_TOP = _hand_block('class="u1-card u1-features"')
HAND_BOTTOM = _hand_block('id="tested"')

def main() -> None:
    data = json.loads(MANIFEST.read_text())
    MANIFEST_TOOLS.update(data["tools"])
    stamp = time.strftime("%d %b %Y")

    android_cards = "".join(card(k) for k in ORDER_ANDROID if k in MANIFEST_TOOLS)
    desktop_cards = "".join(card(k) for k in ORDER_DESKTOP if k in MANIFEST_TOOLS)
    featured = ""

    def tick(key: str) -> tuple[str, str, str]:
        t = MANIFEST_TOOLS.get(key, {})
        a = "✔" if t.get("apk") else "—"
        l = "✔" if t.get("deb") else "—"
        w = "✔" if t.get("exe") else "—"
        return a, l, w

    rows = []
    for key in ("unbolt-home", "unbolt-manager", "polyqon", "unbolt-hub", "rootforge", "orbit"):
        if key not in MANIFEST_TOOLS:
            continue
        a, l, w = tick(key)
        a_cell = a
        if key == "rootforge":
            a_cell = '<span class="dl-tiny">via adb</span>'
        rows.append(
            f'<tr><td>{COPY[key]["name"]}</td>'
            f'<td class="dl-tick">{a_cell}</td>'
            f'<td class="dl-tick">{l}</td><td class="dl-tick">{w}</td></tr>'
        )


    page = TEMPLATE.format(
        stamp=stamp,
        featured=featured,
        android_cards=android_cards,
        desktop_cards=desktop_cards,
        rows="".join(rows),
        home_version=MANIFEST_TOOLS.get("unbolt-home", {}).get("version", ""),
    )

    # The "Unbolt 1" release block was pulled on the owner's order (2026-11-21) because the
    # release it announces is not deployed. Only the "Tested on" table is carried forward.
    if HAND_BOTTOM:
        anchor = "    </main>\n"
        if page.count(anchor) != 1:
            raise SystemExit("build-downloads.py: bottom anchor missing — refusing to write")
        page = page.replace(anchor, HAND_BOTTOM + "\n" + anchor, 1)
    print(f"hand sections preserved: tested={'yes' if HAND_BOTTOM else 'no'} "
          f"(release block pulled)")

    page = page.replace("__STYLE__", asset_token("style.css"))
    page = page.replace("__LIGHT__", asset_token("light.css"))
    page = page.replace("__THEME__", asset_token("theme.js"))
    page = page.replace("__PERF__", asset_token("perf.css"))
    page = page.replace("__SITE__", asset_token("site.js"))
    page = page.replace("__DL__", asset_token("downloads.js"))
    OUT.write_text(page)
    print(f"wrote {OUT} ({len(page)} bytes)")


TEMPLATE = """<!DOCTYPE html>
<html data-section="downloads" data-theme="polyqon" lang="en">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'self' 'unsafe-inline'; script-src 'self' https://static.cloudflareinsights.com 'unsafe-inline'; worker-src 'self'; img-src 'self' data:; manifest-src 'self'; connect-src 'self' https://cloudflareinsights.com; upgrade-insecure-requests; base-uri 'none'; object-src 'none'; form-action 'self'">
    <title>Downloads — Unbolt Inc.</title>
    <meta name="description" content="Free, open-source Android and desktop tools by Unbolt Inc. — Unbolt Home, PolyQon, Unbolt Hub, Unbolt Manager, RootForge and Orbit. GPL-3.0, no ads, no telemetry.">
    <meta property="og:title" content="Downloads — Unbolt Inc.">
    <meta property="og:description" content="Free, open-source Android and desktop tools by Unbolt Inc. — every file published with its SHA-256.">
    <meta property="og:type" content="website">
    <meta property="og:url" content="https://www.getyahrootback.com/downloads/">
    <meta property="og:image" content="https://www.getyahrootback.com/assets/og.png">
    <meta property="og:site_name" content="Unbolt Inc.">
    <meta name="twitter:card" content="summary_large_image">
    <link rel="stylesheet" href="/assets/style.css?v=__STYLE__">
    <link rel="stylesheet" href="/assets/light.css?v=__LIGHT__" media="not all" data-unbolt-light="1">
    <script src="/assets/theme.js?v=__THEME__"></script>
    <link rel="stylesheet" href="/assets/perf.css?v=__PERF__">
    <link rel="icon" type="image/png" href="/assets/favicon.png">
    <meta name="theme-color" content="#0d1219">
    <link rel="manifest" href="/manifest.webmanifest">
    <link rel="canonical" href="https://www.getyahrootback.com/downloads/">
    <link rel="alternate" type="application/atom+xml" title="Unbolt — updates" href="/feed.xml">
    <meta name="color-scheme" content="dark light">
    <link rel="apple-touch-icon" href="/assets/icon-192.png">
  </head>
  <body>
<a class="skip-link" href="#main-content">Skip to content</a>
<nav class="dock" id="dock" aria-label="Primary">
  <div class="rail-sec" aria-hidden="true">Start</div>
  <a data-dock="home" href="/"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 10.5 12 3l9 7.5M5 9.5V21h14V9.5"/></svg><span class="dock-label">Home</span></a>
  <a data-dock="devices" data-submenu="devices" aria-haspopup="true" aria-controls="dock-devices-sub" href="/devices/"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="7" y="3" width="10" height="18" rx="2"/><path d="M10.5 17.5h3"/></svg><span class="dock-label">Devices</span></a>
  <div class="dock-sub" id="dock-devices-sub" role="navigation" aria-label="Devices" hidden>
    <a href="/devices/">Device wiki</a>
    <a href="/devices/plug-in/">Plug in & identify</a>
    <a href="/devices/compare/">Compare devices</a>
    <a href="/devices/verified/">Verified only</a>
    <a href="/devices/submit/">Submit / correct</a>
  </div>
  <div class="rail-sec" aria-hidden="true">Tools</div>
  <a data-dock="guides" data-submenu="guides" aria-haspopup="true" aria-controls="dock-guides-sub" href="/methods/"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v16H6.5A2.5 2.5 0 0 0 4 21.5z"/><path d="M4 5.5v16"/></svg><span class="dock-label">Guides</span></a>
  <div class="dock-sub" id="dock-guides-sub" role="navigation" aria-label="Guides" hidden>
    <a href="/methods/">Root methods</a>
    <a href="/root-payloads/">Root payloads</a>
    <a href="/root-tips/">Root tips</a>
    <a href="/firmware/">Firmware</a>
    <a href="/adb/">ADB reference</a>
    <a href="/troubleshoot/">Troubleshooting</a>
    <a href="/glossary/">Glossary</a>
    <a href="/ios/">iOS lab</a>
  </div>
  <a data-dock="downloads" data-submenu="downloads" aria-haspopup="true" aria-controls="dock-downloads-sub" href="/downloads/"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v10m0 0 4.5-4.5M12 14 7.5 9.5M4 17.5v2a1.5 1.5 0 0 0 1.5 1.5h13a1.5 1.5 0 0 0 1.5-1.5v-2"/></svg><span class="dock-label">Downloads</span></a>
  <div class="dock-sub" id="dock-downloads-sub" role="navigation" aria-label="Downloads" hidden>
    <a href="/apks/">Android apps</a>
    <a href="/programs/">Desktop programs</a>
    <a href="/tools/">Tool pages</a>
    <a href="/edl/">EDL / firehose loaders</a>
    <a href="/downloads/">All downloads</a>
    <a href="/downloads/SHA256SUMS.txt">Checksums</a>
  </div>
  <a data-dock="projects" data-submenu="projects" aria-haspopup="true" aria-controls="dock-projects-sub" href="/fold6/"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 3h8M9 3v4l-4 11a2 2 0 0 0 1.9 2.6h10.2A2 2 0 0 0 19 18l-4-11V3"/></svg><span class="dock-label">Projects</span></a>
  <div class="dock-sub" id="dock-projects-sub" role="navigation" aria-label="Projects" hidden>
    <a href="/fold6/">Fold 6</a>
    <a href="/rabbit-r1/">Rabbit R1</a>
    <a href="/nethunter/">NetHunter</a>
    <a href="/stemcell/">Stemcell</a>
    <a href="/packs/">Design packs</a>
    <a href="/journeys/">Journeys</a>
    <a href="/status/">Unlock status</a>
  </div>
  <a data-dock="crucible" href="/crucible/"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 3h6M10 3v6l-5 9a2 2 0 0 0 1.8 3h10.4A2 2 0 0 0 19 18l-5-9V3"/><path d="M7 15h10"/></svg><span class="dock-label">Crucible</span></a>
  <div class="rail-sec" aria-hidden="true">Learn</div>
  <a data-dock="research" data-submenu="research" aria-haspopup="true" aria-controls="dock-research-sub" href="/research/"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 4.5 4.5"/></svg><span class="dock-label">Research</span></a>
  <div class="dock-sub" id="dock-research-sub" role="navigation" aria-label="Research" hidden>
    <a href="/research/">Research library</a>
    <a href="/evidence/">Evidence</a>
    <a href="/breakthroughs/">Breakthroughs</a>
    <a href="/cves/">CVEs</a>
    <a href="/playground/">Playground</a>
  </div>
  <div class="rail-sec" aria-hidden="true">Connect</div>
  <a data-dock="community" href="/community/"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="8" r="3"/><path d="M3.5 19a5.5 5.5 0 0 1 11 0"/><circle cx="17" cy="9" r="2.5"/><path d="M15.5 14.5a4.5 4.5 0 0 1 5 4.5"/></svg><span class="dock-label">Community</span></a>
  <a data-dock="search" href="/search/"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 4.5 4.5"/></svg><span class="dock-label">Search</span></a>
  <a data-dock="more" data-submenu="more" aria-haspopup="true" aria-controls="dock-more-sub" href="/start/"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="12" r="1.7"/><circle cx="12" cy="12" r="1.7"/><circle cx="19" cy="12" r="1.7"/></svg><span class="dock-label">About</span></a>
  <div class="dock-sub" id="dock-more-sub" role="navigation" aria-label="About" hidden>
    <a href="/about/">About</a>
    <a href="/credits/">Credits</a>
    <a href="/donate/">Donate</a>
    <a href="/corrections/">Corrections</a>
    <a href="/security/">Security</a>
    <a href="/privacy/">Privacy</a>
    <a href="/terms/">Terms</a>
    <a href="/start/">Start here</a>
  </div>
</nav>
    <div class="aurora-particles"></div>
    <header class="topbar">
      <div class="topbar-in">
        <a class="logo" href="/"><span class="logo-prompt">$</span> unbolt<span class="caret">.</span><span class="logo-sub">inc</span></a>
        <span class="live" title="active research">live<span class="led"></span></span>
      </div>
    </header>
    <main class="page" id="main-content">
      <article class="content">
        <h1>Downloads <span class="accent">/ Unbolt Tools</span></h1>

        <div class="ship-notice">
          <span class="ship-kicker"><span class="ship-dot" aria-hidden="true"></span>Coming soon</span>
          <span class="ship-text"><strong>The Unbolt One desktop suite</strong> — rebuilt to match the new apps — lands soon.</span>
        </div>

        <section class="dl-vol5" aria-label="Unbolt One staged">
          <p class="dl-vol5-kicker">Unbolt One</p>
          <h2 class="dl-vol5-title">Unbolt One is staged for release.</h2>
          <p class="dl-vol5-sub">The first non-beta release: every tool rebuilt, every known bug fixed, and more new
            features than any drop before it. Same rules as always — GPL-3.0, no account, no telemetry, every file
            published with its SHA-256.</p>
          <ul class="dl-vol5-points">
            <li><strong>PolyQon</strong> — recolour, motion and boot animations in one app, plus a desktop link that drives it over adb.</li>
            <li><strong>Unbolt Home</strong> — per-display layout, widget stacking, Nova import, and a dock you can actually leave empty.</li>
            <li><strong>Unbolt Hub</strong> — a device dashboard, an offline copy of this site, and a Playground with nine toys.</li>
            <li><strong>Unbolt Manager</strong> — root health, Module Lab, LSPosed and a module Store that screens before it installs.</li>
            <li><strong>RootForge &amp; Orbit</strong> — root routes matched to the exact build, and firmware straight from Samsung's servers.</li>
          </ul>
          <p class="dl-vol5-more">The full change list for each tool is on its card below.</p>
        </section>

        <section class="dl-hero">
          <p class="dl-hero-lead">Free, open-source tools for Android and the desktop. GPL-3.0 · no ads, no accounts, no telemetry.</p>
          <p class="dl-hero-sub">Pick a tool, pick your platform, done. Every file is published with its size and SHA-256, and each card shows the exact hash to compare. Versions come from one manifest, so every number on this page agrees with the file it sits next to.</p>
          <div class="dl-hero-facts">
            <span>GPL-3.0 source</span>
            <span>no account</span>
            <span>no trackers</span>
            <span>hash on every file</span>
            <span class="dl-total" id="dl-total" hidden></span>
          </div>
          <div class="trust-strip" aria-label="Licences and verification">
            <a class="method-chip green" rel="license" href="https://www.gnu.org/licenses/gpl-3.0.html">GPL-3.0</a>
            <a class="method-chip blue" rel="license" href="https://www.apache.org/licenses/LICENSE-2.0">Apache-2.0 upstream notices</a>
            <a class="method-chip amber" href="/downloads/SHA256SUMS.txt">SHA256SUMS.txt</a>
            <a class="method-chip green" href="/security/#verify">How verification works</a>
          </div>
        </section>

        <div class="alert-banner">
          <strong>Android floors differ per app.</strong> Unbolt Home needs Android 8+, Unbolt Manager 8+, PolyQon 8+ and Hub 7+.
          On Samsung you also get the One UI preset, system overlays, QMG boot animations and the Xposed tweak set. Nothing is locked to one manufacturer.
        </div>

        <details class="gloss dl-install">
          <summary>How to install</summary>
          <p><strong>APK:</strong> download it on the phone, tap the file, allow “install unknown apps” for your browser or file manager, then tap Install. The Xposed module additionally needs LSPosed enabled.</p>
          <p><strong>Debian / Ubuntu:</strong> <code>sudo apt install ./file.deb</code> (or <code>sudo dpkg -i file.deb</code>), then launch it from the menu.</p>
          <p><strong>Windows:</strong> the <code>.exe</code> builds are standalone — no installer, no service, no bundled toolbars.</p>
        </details>

        <nav class="dl-jump" aria-label="Jump to section">
          <a href="#android">Android</a>
          <a href="#desktop">Desktop</a>
          <a href="#firehose">EDL / firehose</a>
          <a href="#runs-on">What runs where</a>
          <a href="#tested">Tested on</a>
        </nav>

        <h2 class="sec-title" id="android">android<span class="anchor-alias" id="apk" aria-hidden="true"></span></h2>
        <p class="dl-group-note">Sideload with your browser or <code>adb install</code>. Root is optional unless a feature says otherwise.</p>
        <div class="ux-platform" id="dl-platform" role="group" aria-label="Filter downloads by platform">
          <button type="button" data-plat="all" class="active">All</button>
          <button type="button" data-plat="android">Android</button>
          <button type="button" data-plat="linux">Linux .deb</button>
          <button type="button" data-plat="windows">Windows .exe</button>
          <button type="button" id="dl-detail" aria-pressed="false">Detailed view</button>
        </div>
        <div class="dl-grid">{android_cards}
</div>

        <h2 class="sec-title" id="desktop">desktop<span class="anchor-alias" id="pc" aria-hidden="true"></span></h2>
        <p class="dl-group-note">RootForge and Orbit are desktop-only. Install the <code>.deb</code> on Debian/Ubuntu, or run the standalone <code>.exe</code> on Windows. PolyQon and Unbolt Hub ship desktop builds too — the buttons are on their cards above.</p>
        <div class="dl-grid">{desktop_cards}
</div>

        <h2 class="sec-title" id="firehose">edl / firehose<span class="anchor-alias" id="loaders" aria-hidden="true"></span></h2>
        <p class="dl-group-note">Free Samsung firehose programmers and root payloads, matched to the build they were pulled from. No account, no key, no installer — every file carries its SHA-256.</p>
        <div class="dl-grid">
          <article class="dl-card dl-card--edl">
            <div class="dl-card-head">
              <h3 class="dl-name">EDL / firehose loaders</h3>
            </div>
            <p class="dl-kind">Samsung programmers · .bin and .elf</p>
            <div class="dl-card-mark" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M7 4h10v3H7zM5 7h14v10H5z"/><path d="M9 11h6M12 9v6"/><path d="M8 17v3M16 17v3"/></svg></div>
            <p class="dl-lead">27 free firehose programmers across the Fold, Flip and S-series, with the root payloads extracted from the same builds.</p>
            <ul class="dl-chips"><li>27 loaders</li><li>Fold / Flip / S-series</li><li>root payloads</li></ul>
            <ul class="dl-features">
              <li>Each loader is listed against the build it fits, so the wrong update bit cannot be picked by accident.</li>
              <li>Straight files — no archive, no key, no activation.</li>
              <li>Every file is in <a href="/downloads/SHA256SUMS.txt">SHA256SUMS.txt</a> alongside the apps.</li>
            </ul>
            <div class="dl-cta"><a class="btn dl-os" href="/edl/"><span>EDL catalogue</span><b>27 loaders</b></a><a class="dl-more" href="/downloads/SHA256SUMS.txt">Checksums →</a></div>
          </article>
        </div>

        <h2 class="sec-title" id="runs-on">what runs where<span class="anchor-alias" id="edl" aria-hidden="true"></span></h2>
        <div class="m-table-wrap">
          <table class="m-table dl-matrix">
            <thead><tr><th>tool</th><th>Android</th><th>Linux</th><th>Windows</th></tr></thead>
            <tbody>{rows}</tbody>
          </table>
        </div>
        <p class="muted small">Tested on Ubuntu 26.04 and Windows 11. Cloud-tested on TestingBot (Android 13–17). macOS: run the desktop tools from source or via Wine — there is no native macOS build yet.</p>

        <p class="muted small">This page is generated from <a href="/assets/versions.json"><code>/assets/versions.json</code></a> on {stamp}; versions appear only on the download buttons so they can never disagree with the files.</p>
      </article>
    </main>
    <footer class="footer">
      <div class="footer-in">
        <div class="footer-company">
          Unbolt Lab (GetYahRootBack) · GPL-3.0 · built by hand, tested on real phones
        </div>
        <div>
          <span class="logo-prompt">$</span> All research is tested on our own hardware. We document root and bootloader workflows so you can unlock devices you own.
        </div>
        <div class="footer-links">
          <a href="/devices/">Devices</a>
          <a href="/downloads/">Downloads</a>
          <a href="/community/">Community</a>
          <a href="/search/">Search</a>
          <a href="/about/">About</a>
          <a href="/donate/">Donate</a>
          <a href="/security/">Security</a>
          <a href="/privacy/">Privacy</a>
          <a href="https://codeberg.org/getbacktoyahroots" target="_blank" rel="noopener noreferrer">Source</a></div>
        <div class="visit-counter" id="visit-counter" title="live site traffic">
          <span class="visit-pip"></span>
          <span class="visit-total" id="visit-total">—</span> views
          <span class="visit-sep">·</span>
          <span class="visit-today" id="visit-today">—</span> today
        </div>
      </div>
    </footer>
    <script src="/assets/site.js?v=__SITE__" defer></script>
    <script src="/assets/downloads.js?v=__DL__" defer></script>
    <script src="/assets/lightbox.js?v=1" defer></script>
  </body>
</html>
"""

if __name__ == "__main__":
    main()
