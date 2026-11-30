#!/usr/bin/env python3
"""Add missing devices to the wiki: appends entries to devices-index.json and
generates a full page per device (specs, root methods, unlock notes, gotchas,
Unbolt-tools support, sources). New entries are marked manual-unverified so the
wiki's honesty gates show them as community-data-needed until verified.

Pages are rendered on the same chassis as an existing device page (head, dock,
header, footer, CSS/JS tokens, dev-pager, dev-foot), so a new page matches the
rest of the wiki instead of the old standalone template.

Usage:
    python3 tools/add-devices.py                            # every missing device in DEVICES
    python3 tools/add-devices.py vivo--x300 honor--magic8   # only these slugs
"""
import json, re, sys, datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
INDEX = ROOT / "public/assets/devices-index.json"
# Current-generation page used for the surrounding chrome (head, dock, header, footer).
CHROME = ROOT / "public/devices/samsung--galaxy-z-fold-7/index.html"
TODAY = datetime.date.today().isoformat()

DEVICES = [
    dict(slug="vivo--x300", title="Vivo X300", brand="Vivo",
         android="16 (OriginOS 6)", soc="MediaTek Dimensity 9500 (3 nm)", released="2025-10-17",
         display="6.31\" LTPO AMOLED, 2640 x 1216, 1-120 Hz, 4500 nits peak",
         battery="6040 mAh Si/C (5360 mAh in EU markets), 90W wired, 40W wireless",
         memory="12 GB / 16 GB RAM, 256 GB / 512 GB / 1 TB",
         camera="200 MP ZEISS main + 50 MP ZEISS APO telephoto + 50 MP ultrawide",
         bootloader="locked \u2014 vivo ships no official unlock for X-series retail firmware",
         status="No official route \u2014 no unlock, so no Magisk / KernelSU",
         root="None public. With no bootloader unlock there is no way to flash a patched init_boot, so Magisk and KernelSU do not apply. No community exploit is published for the Dimensity 9500 X300; treat any paid \u0027root vivo X300\u0027 service as unverified.",
         unlock="vivo does not run an unlock-token service, and the OEM-unlock toggle in Developer options does not unlock retail X-series firmware. No official route on the X300, and no unofficial unlock is documented for this model either.",
         gotchas="No documented route to root, a custom ROM or a custom kernel. Dimensity 9500 is a MediaTek platform and no public BROM/EDL unlock path is documented for current vivo MediaTek models. EU units carry a smaller cell (5360 mAh) than global (6040 mAh), so spec sheets disagree by market.",
         tools="RootForge: no unlock profile (bootloader locked) \u00b7 Orbit: not a Samsung device \u00b7 PolyQon: partial (AOSP) \u00b7 Unbolt Home: full launcher support.",
         spec_url="https://www.vivo.com/en/products/x300",
         sources=[("vivo X300 product page (global)", "https://www.vivo.com/en/products/x300"),
                  ("vivo India X300 spec sheet \u2014 Android 16, OriginOS 6, RAM/ROM SKUs, 6040 mAh",
                   "https://www.vivo.com/in/products/param/x300"),
                  ("vivo China X300 spec page \u2014 Dimensity 9500, 1-120 Hz, 12/16 GB + up to 1 TB",
                   "https://www.vivo.com.cn/vivo/param/x300"),
                  ("GSMArena \u2014 announced 2025-10-13, released 2025-10-17 (facts only)",
                   "https://www.gsmarena.com/vivo_x300_5g-14224.php"),
                  ("Community unlock-policy tracker \u2014 vivo/iQOO offer no official unlocking",
                   "https://deepwiki.com/melontini/bootloader-unlock-wall-of-shame/4.8-other-manufacturers:-difficult-to-unlock")],
         prev=("vivo--x100", "Vivo X100"), next=("vivo--x90", "Vivo X90")),
    dict(slug="honor--magic8", title="Honor Magic8", brand="Honor",
         android="16 (MagicOS 10)", soc="Qualcomm Snapdragon 8 Elite Gen 5 (SM8850-AC)", released="2025-10-23",
         display="6.58\" LTPO OLED, 1256 x 2760, 120 Hz, 6000 nits peak",
         battery="7000 mAh Si/C (6820 mAh rated), 90W wired, 80W wireless",
         memory="12 GB / 16 GB RAM, 256 GB / 512 GB / 1 TB",
         camera="50 MP main + 64 MP telephoto + 50 MP ultrawide (50 MP front)",
         bootloader="locked \u2014 Honor issues no unlock codes",
         status="No official route \u2014 no unlock, so no Magisk / KernelSU",
         root="None public. Honor stopped issuing bootloader unlock codes when the Huawei/Honor code service closed in 2018, and the Magic8 bootloader refuses fastboot oem unlock. No community exploit is published for the Snapdragon 8 Elite Gen 5 Magic8; treat paid unlock services as unverified.",
         unlock="No official route. The OEM-unlock toggle appears under Developer options on some builds but does not unlock the bootloader; community reports on recent Magic models say fastboot still refuses.",
         gotchas="No documented route to root or a custom ROM. Developer-options OEM unlocking is decorative on Magic models, so do not buy an unlock service on the strength of that toggle. Firmware and battery capacity differ by market (China vs global).",
         tools="RootForge: no unlock profile (bootloader locked) \u00b7 Orbit: not a Samsung device \u00b7 PolyQon: partial (MagicOS) \u00b7 Unbolt Home: full launcher support.",
         spec_url="https://www.honor.com/cn/phones/honor-magic8/",
         sources=[("Honor Magic8 product page (China) \u2014 6.58 in, 7000 mAh, 90W/80W",
                   "https://www.honor.com/cn/phones/honor-magic8/"),
                  ("Honor global press release \u2014 Magic8 series launch, 2025-10-15",
                   "https://www.honor.com/global/news/honor-magic8-china-launch/"),
                  ("GSMArena \u2014 announced 2025-10-15, released 2025-10-23, SM8850-AC (facts only)",
                   "https://www.gsmarena.com/honor_magic8_5g-14232.php"),
                  ("Community unlock-policy tracker \u2014 Honor issues no official codes",
                   "https://deepwiki.com/melontini/bootloader-unlock-wall-of-shame/4.8-other-manufacturers:-difficult-to-unlock")],
         prev=("honor--gt", "Honor GT"), next=("honor--magic8-lite", "Honor Magic8 Lite")),
    dict(slug="samsung--galaxy-s26-plus", title="Samsung Galaxy S26+", brand="Samsung",
         android="16", soc="Snapdragon 8 Elite for Galaxy / Exynos 2600", released="2026-01",
         display="6.9\" Dynamic AMOLED 2X, 1440p, LTPO 1-120 Hz", battery="4900 mAh", memory="12 GB RAM",
         bootloader="varies — OEM-unlock toggle removed from recent One UI 8 US builds",
         status="Magisk / KernelSU after unlock (EU/Exynos); locked Snapdragon: research ongoing",
         root="Magisk / KernelSU-Next after unlocking (Exynos and EU Snapdragon). Locked US models: no public route — CVE-2026-43499 research covers bit-4 builds.",
         unlock="OEM-unlock toggle where available (varies by CSC), then Odin flash of a patched init_boot.",
         gotchas="Knox trips permanently; bit-downgrade flashing is refused; US Snapdragon builds ship without the toggle.",
         tools="RootForge: full profile · Orbit: FUS firmware available · PolyQon: One UI 8 supported · Unbolt Home: full launcher support."),
    dict(slug="samsung--galaxy-a56", title="Samsung Galaxy A56", brand="Samsung",
         android="16", soc="Exynos 1580", released="2026-03",
         display="6.7\" Super AMOLED, 1080p, 120 Hz", battery="5000 mAh", memory="8 GB RAM",
         bootloader="unlockable (EU); OEM toggle absent on US builds",
         status="Magisk / KernelSU after unlock",
         root="Magisk / KernelSU-Next after unlocking. US models: no public route.",
         unlock="OEM-unlock toggle, then Odin flash of a patched init_boot.",
         gotchas="Knox trips permanently; bit-downgrade refused.",
         tools="RootForge: full profile · Orbit: FUS firmware available · PolyQon: One UI 8 supported · Unbolt Home: full launcher support."),
    dict(slug="samsung--galaxy-a36", title="Samsung Galaxy A36", brand="Samsung",
         android="16", soc="Snapdragon 6 Gen 4", released="2026-03",
         display="6.6\" Super AMOLED, 1080p, 120 Hz", battery="5000 mAh", memory="8 GB RAM",
         bootloader="unlockable (EU); US builds locked",
         status="Magisk / KernelSU after unlock",
         root="Magisk / KernelSU-Next after unlocking. US models: no public route.",
         unlock="OEM-unlock toggle, then Odin flash of a patched init_boot.",
         gotchas="Knox trips permanently.",
         tools="RootForge: full profile · Orbit: FUS firmware available · PolyQon: One UI 8 supported · Unbolt Home: full launcher support."),
    dict(slug="samsung--galaxy-m16", title="Samsung Galaxy M16", brand="Samsung",
         android="16", soc="Dimensity 6300", released="2026",
         display="6.7\" Super AMOLED, 90 Hz", battery="6000 mAh", memory="6 GB RAM",
         bootloader="varies by region; many builds keep the OEM toggle",
         status="Magisk / KernelSU after unlock",
         root="Magisk / KernelSU-Next after unlocking.",
         unlock="OEM-unlock toggle, then Odin flash of a patched init_boot.",
         gotchas="Knox trips permanently; region-dependent toggle.",
         tools="RootForge: full profile · Orbit: FUS firmware available · PolyQon: One UI 8 supported · Unbolt Home: full launcher support."),
    dict(slug="samsung--galaxy-f16", title="Samsung Galaxy F16", brand="Samsung",
         android="16", soc="Dimensity 6300", released="2026",
         display="6.7\" Super AMOLED, 90 Hz", battery="6000 mAh", memory="6 GB RAM",
         bootloader="varies by region",
         status="Magisk / KernelSU after unlock",
         root="Magisk / KernelSU-Next after unlocking.",
         unlock="OEM-unlock toggle, then Odin flash of a patched init_boot.",
         gotchas="Knox trips permanently.",
         tools="RootForge: full profile · Orbit: FUS firmware available · PolyQon: One UI 8 supported · Unbolt Home: full launcher support."),
    dict(slug="google--pixel-10a", title="Google Pixel 10a", brand="Google",
         android="17", soc="Google Tensor G5", released="2026-08",
         display="6.3\" OLED, 1080p, 120 Hz", battery="5100 mAh", memory="8 GB RAM",
         bootloader="unlockable (fastboot flashing unlock)",
         status="Magisk / KernelSU",
         root="Magisk or KernelSU via a patched init_boot after fastboot unlock.",
         unlock="Enable OEM unlocking in Developer options, then `fastboot flashing unlock`.",
         gotchas="Unlock wipes the device. US carrier models may restrict the toggle.",
         tools="RootForge: full profile · Orbit: factory images via Google · PolyQon: partial (AOSP) · Unbolt Home: full launcher support."),
    dict(slug="google--pixel-9a", title="Google Pixel 9a", brand="Google",
         android="15", soc="Google Tensor G4", released="2025-04",
         display="6.3\" OLED, 1080p, 120 Hz", battery="5100 mAh", memory="8 GB RAM",
         bootloader="unlockable (fastboot flashing unlock)",
         status="Magisk / KernelSU",
         root="Magisk or KernelSU via a patched init_boot after fastboot unlock.",
         unlock="Enable OEM unlocking, then `fastboot flashing unlock`.",
         gotchas="Unlock wipes the device.",
         tools="RootForge: full profile · Orbit: factory images via Google · PolyQon: partial (AOSP) · Unbolt Home: full launcher support."),
    dict(slug="nothing--nothing-phone-3", title="Nothing Phone 3", brand="Nothing",
         android="15", soc="Snapdragon 8s Gen 3", released="2025-07",
         display="6.8\" LTPO OLED, 1440p, 120 Hz", battery="5000 mAh", memory="12 GB RAM",
         bootloader="unlockable",
         status="Magisk / KernelSU",
         root="Magisk or KernelSU after fastboot unlock.",
         unlock="Fastboot unlock; Nothing publishes kernel sources.",
         gotchas="Unlock wipes the device.",
         tools="RootForge: full profile · Orbit: not a Samsung device (use Nothing sources) · PolyQon: partial (AOSP) · Unbolt Home: full launcher support."),
    dict(slug="nothing--nothing-phone-3a-pro", title="Nothing Phone 3a Pro", brand="Nothing",
         android="15", soc="Snapdragon 7s Gen 3", released="2025-03",
         display="6.77\" AMOLED, 1080p, 120 Hz", battery="5000 mAh", memory="8 GB RAM",
         bootloader="unlockable",
         status="Magisk / KernelSU",
         root="Magisk or KernelSU after fastboot unlock.",
         unlock="Fastboot unlock.",
         gotchas="Unlock wipes the device.",
         tools="RootForge: full profile · Orbit: not a Samsung device · PolyQon: partial (AOSP) · Unbolt Home: full launcher support."),
    dict(slug="oneplus--oneplus-14", title="OnePlus 14", brand="Oneplus",
         android="16", soc="Snapdragon 8 Elite", released="2026-01",
         display="6.82\" LTPO AMOLED, 1440p, 120 Hz", battery="6000 mAh", memory="12 GB RAM",
         bootloader="unlockable",
         status="Magisk / KernelSU",
         root="Magisk or KernelSU after fastboot unlock.",
         unlock="Fastboot unlock; OnePlus provides kernel sources.",
         gotchas="Unlock wipes the device; regional restrictions may apply.",
         tools="RootForge: full profile · Orbit: not a Samsung device · PolyQon: partial (AOSP) · Unbolt Home: full launcher support."),
    dict(slug="oneplus--oneplus-open-2", title="OnePlus Open 2", brand="Oneplus",
         android="15", soc="Snapdragon 8 Gen 3", released="2025-07",
         display="8.0\" inner + 6.5\" cover AMOLED, 120 Hz", battery="5700 mAh", memory="12 GB RAM",
         bootloader="unlockable",
         status="Magisk / KernelSU",
         root="Magisk or KernelSU after fastboot unlock.",
         unlock="Fastboot unlock.",
         gotchas="Unlock wipes the device; foldable firmware quirks.",
         tools="RootForge: full profile · Orbit: not a Samsung device · PolyQon: partial (AOSP) · Unbolt Home: foldable launcher support."),
    dict(slug="xiaomi--xiaomi-17", title="Xiaomi 17", brand="Xiaomi",
         android="16", soc="Snapdragon 8s Elite", released="2026-03",
         display="6.73\" AMOLED, 1440p, 120 Hz", battery="5300 mAh", memory="12 GB RAM",
         bootloader="unlockable via Mi Unlock",
         status="Magisk after Mi Unlock",
         root="Magisk or KernelSU after the Mi Unlock wait period.",
         unlock="Mi Unlock tool (account-bound, ~7-day wait).",
         gotchas="Unlock wipes the device; HyperOS restrictions.",
         tools="RootForge: full profile · Orbit: not a Samsung device · PolyQon: partial (HyperOS) · Unbolt Home: full launcher support."),
    dict(slug="xiaomi--xiaomi-17-ultra", title="Xiaomi 17 Ultra", brand="Xiaomi",
         android="16", soc="Snapdragon 8 Elite", released="2026-03",
         display="6.81\" AMOLED, 1440p, 120 Hz", battery="6000 mAh", memory="16 GB RAM",
         bootloader="unlockable via Mi Unlock",
         status="Magisk after Mi Unlock",
         root="Magisk or KernelSU after the Mi Unlock wait period.",
         unlock="Mi Unlock tool.",
         gotchas="Unlock wipes the device.",
         tools="RootForge: full profile · Orbit: not a Samsung device · PolyQon: partial (HyperOS) · Unbolt Home: full launcher support."),
    dict(slug="xiaomi--redmi-note-15", title="Xiaomi Redmi Note 15", brand="Xiaomi",
         android="15", soc="Dimensity 7300", released="2025-09",
         display="6.67\" AMOLED, 1080p, 120 Hz", battery="5110 mAh", memory="8 GB RAM",
         bootloader="unlockable via Mi Unlock",
         status="Magisk after Mi Unlock",
         root="Magisk or KernelSU after the Mi Unlock wait period.",
         unlock="Mi Unlock tool.",
         gotchas="Unlock wipes the device.",
         tools="RootForge: full profile · Orbit: not a Samsung device · PolyQon: partial (HyperOS) · Unbolt Home: full launcher support."),
    dict(slug="asus--rog-phone-9", title="Asus ROG Phone 9", brand="Asus",
         android="15", soc="Snapdragon 8 Elite", released="2024-11",
         display="6.78\" AMOLED, 1080p, 165 Hz", battery="5800 mAh", memory="12 GB RAM",
         bootloader="unlockable via official Asus unlock tool",
         status="Magisk / KernelSU after unlock",
         root="Magisk or KernelSU after the official Asus unlock.",
         unlock="Asus unlock tool (app-based, account required).",
         gotchas="Unlock wipes the device and voids the Asus warranty.",
         tools="RootForge: full profile · Orbit: not a Samsung device · PolyQon: partial (AOSP) · Unbolt Home: full launcher support."),
]


def esc(s):
    return (str(s).replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").replace('"', "&quot;"))


def chrome():
    src = CHROME.read_text(encoding="utf-8")
    head, rest = src.split('<main class="page"', 1)
    foot = '<footer class="footer">' + rest.split('<footer class="footer">', 1)[1]
    return head, foot


def render_page(dev, head, foot):
    title, slug = dev["title"], dev["slug"]
    desc = (f"{title}: specs, Android version, bootloader and OEM-unlock state, and "
            f"which rooting methods apply \u2014 Unbolt device wiki.")
    head = re.sub(r"<title>.*?</title>", f"<title>{esc(title)} \u2014 Unbolt Inc.</title>", head, flags=re.S)
    head = re.sub(r'<meta name="description" content=".*?">',
                  f'<meta name="description" content="{esc(desc)}">', head, flags=re.S)
    head = re.sub(r'<meta property="og:title" content=".*?">',
                  f'<meta property="og:title" content="{esc(title)} \u2014 Unbolt Inc.">', head, flags=re.S)
    head = re.sub(r'<meta property="og:description" content=".*?">',
                  f'<meta property="og:description" content="{esc(desc)}">', head, flags=re.S)
    head = re.sub(r'<meta property="og:url" content=".*?">',
                  f'<meta property="og:url" content="https://www.getyahrootback.com/devices/{slug}/">',
                  head, flags=re.S)

    brand_slug = re.sub(r"[^a-z0-9]+", "-", dev["brand"].lower()).strip("-")
    # The chrome carries the template device's structured data and canonical URL;
    # rewrite both for this device, as every other device page does.
    page_url = f"https://www.getyahrootback.com/devices/{slug}/"
    article_ld = json.dumps({
        "@context": "https://schema.org", "@type": "TechArticle",
        "headline": title, "name": title,
        "description": f"{title}: specs, Android version, bootloader and OEM-unlock state.",
        "url": page_url,
    })
    crumb_ld = json.dumps({
        "@context": "https://schema.org", "@type": "BreadcrumbList",
        "itemListElement": [
            {"@type": "ListItem", "position": 1, "name": "Home",
             "item": "https://www.getyahrootback.com/"},
            {"@type": "ListItem", "position": 2, "name": "Devices",
             "item": "https://www.getyahrootback.com/devices/"},
            {"@type": "ListItem", "position": 3, "name": dev["brand"],
             "item": f"https://www.getyahrootback.com/devices/{brand_slug}/"},
            {"@type": "ListItem", "position": 4, "name": title, "item": page_url},
        ],
    })
    head = re.sub(r'<script type="application/ld\+json">\{"@context": "https://schema\.org", "@type": "TechArticle".*?</script>',
                  lambda m: '<script type="application/ld+json">' + article_ld + '</script>',
                  head, flags=re.S)
    head = re.sub(r'<script type="application/ld\+json">\{"@context": "https://schema\.org", "@type": "BreadcrumbList".*?</script>',
                  lambda m: '<script type="application/ld+json">' + crumb_ld + '</script>',
                  head, flags=re.S)
    head = re.sub(r'<link rel="canonical" href=".*?">',
                  f'<link rel="canonical" href="{page_url}">', head, flags=re.S)
    facts = [
        ("Brand", dev["brand"]),
        ("Model", dev["title"]),
        ("Released", dev["released"]),
        ("Android version", dev["android"]),
        ("Kernel", "\u2014"),
        ("SoC", dev["soc"]),
    ]
    if dev.get("camera"):
        facts.append(("Camera", dev["camera"]))
    facts += [
        ("Display", dev["display"]),
        ("Battery", dev["battery"]),
        ("Memory", dev["memory"]),
        ("Bootloader", dev["bootloader"]),
        ("Root status", dev["status"]),
    ]
    facts_html = "\n".join(f'            <li><strong>{esc(k)}:</strong> {esc(v)}</li>' for k, v in facts)
    sources_html = "\n".join(
        f'            <li><a href="{esc(u)}" target="_blank" rel="noopener noreferrer">{esc(l)}</a></li>'
        for l, u in dev["sources"])
    prev_slug, prev_title = dev["prev"]
    next_slug, next_title = dev["next"]

    body = f'''<main class="page" id="main-content">
      <nav class="crumb" aria-label="Breadcrumb">
        <a href="../../">home</a><span>/</span><a href="/devices/">devices</a><span>/</span><a href="/devices/{esc(brand_slug)}/">{esc(dev["brand"])}</a><span>/</span><span>{esc(title)}</span>
</nav>
        <aside class="toc">
          <div class="toc-title">
            On this page
</div>
          <a class="toc-lvl2" href="./#root-methods-what-works">Root methods (what works)</a><a class="toc-lvl2" href="./#unlock-notes">Unlock notes</a><a class="toc-lvl2" href="./#unbolt-tools">Unbolt tools</a><a class="toc-lvl2" href="./#gotchas">Gotchas</a><a class="toc-lvl2" href="./#sources">Sources</a><a class="toc-lvl2" href="./#submitted-by">Submitted by</a>
</aside>
        <article class="content">
          <h1>
            {esc(title)}
</h1>
          <ul>
{facts_html}
</ul>
          <h2 id="root-methods-what-works">
            Root methods (what works)
</h2>
          <p><strong>Unverified stub.</strong> Nothing on this page has been reproduced on hardware we own.</p>
          <p>{esc(dev["root"])}</p>
          <h2 id="unlock-notes">
            Unlock notes
</h2>
          <p>{esc(dev["unlock"])}</p>
          <h2 id="unbolt-tools">
            Unbolt tools
</h2>
          <p>{esc(dev["tools"])}</p>
          <h2 id="gotchas">
            Gotchas
</h2>
          <p>{esc(dev["gotchas"])}</p>
          <h2 id="sources">
            Sources
</h2>
          <ul>
{sources_html}
            <li><strong>Manually added on {TODAY}</strong> \u2014 specs taken from the manufacturer pages above; needs community verification.</li>
</ul>
          <h2 id="submitted-by">
            Submitted by
</h2>
          <p>Unbolt Inc. \u2014 manual entry, needs community verification</p>
          <span class="fresh-badge unknown">unverified stub \u2014 community data needed</span>
<nav class="dev-pager" aria-label="Device navigation">
  <a class="btn ghost" href="/devices/{esc(prev_slug)}/">\u2190 {esc(prev_title)}</a>
  <a class="btn ghost" href="/devices/compare/?a={esc(slug)}">Compare</a>
  <a class="btn ghost" href="/devices/{esc(next_slug)}/">{esc(next_title)} \u2192</a>
</nav>
          <div class="dev-foot">
            <a class="btn ghost" href="/devices/">\u2190 All devices</a><a class="btn ghost" href="../../methods/">What Do These Methods Mean?</a><a class="btn ghost" href="../submit/">Correct This Page</a>
</div>
</article>
</main>
'''
    return head + body + foot


def main(argv):
    wanted = [a for a in argv if not a.startswith("-")]
    known = {d["slug"] for d in DEVICES}
    unknown = [s for s in wanted if s not in known]
    if unknown:
        sys.exit("unknown slug(s) not in DEVICES: " + ", ".join(unknown))
    data = json.loads(INDEX.read_text())
    existing = {d["slug"] for d in data}
    head, foot = chrome()
    added = []
    for dev in DEVICES:
        if wanted and dev["slug"] not in wanted:
            continue
        if dev["slug"] in existing:
            print("skip (exists):", dev["slug"])
            continue
        entry = {
            "slug": dev["slug"], "title": dev["title"], "brand": dev["brand"],
            "android": dev["android"], "kernel": "\u2014", "soc": dev["soc"],
            "bootloader": dev["bootloader"], "status": dev["status"],
            "released": dev["released"], "last_verified": TODAY,
            "fresh": "unknown", "enrichment_status": "manual-unverified",
            "enrichment_match_score": 0, "spec_source": "manufacturer pages",
            "official_spec_url": dev["spec_url"],
            "spec_checked": TODAY, "display": dev["display"], "battery": dev["battery"],
            "memory": dev["memory"], "verified": False, "verified_by": "manual-entry",
        }
        data.append(entry)
        added.append(dev)
        out = ROOT / "public/devices" / dev["slug"] / "index.html"
        out.parent.mkdir(parents=True, exist_ok=True)
        out.write_text(render_page(dev, head, foot), encoding="utf-8")

    INDEX.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n")
    print("added:", len(added), "devices; total now", len(data))
    for d in added:
        print("  ", d["slug"])


if __name__ == "__main__":
    main(sys.argv[1:])
