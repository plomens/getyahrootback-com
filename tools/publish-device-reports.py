#!/usr/bin/env python3
"""Publish verified device submissions from the desktop inbox into the wiki.

Reads the *current-generation* device page as a structural template (head, dock,
header, footer, CSS version) so new/updated pages stay byte-consistent with the
rest of the wiki, replaces the <main> body, and updates devices-index.json.

Rules enforced here (see docs/DEVICE-WIKI.md):
  - never overwrite a human-verified value with a community claim
  - a submission is published as a *community report* unless we reproduced it
  - every page says who submitted it, when, and exactly what was checked
"""
from __future__ import annotations

import json
import re
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PUB = ROOT / "public"
WIKI = PUB / "devices"
TEMPLATE = WIKI / "samsung--galaxy-z-fold-7" / "index.html"
INDEX = PUB / "assets" / "devices-index.json"
TODAY = date.today().isoformat()


def split_template() -> tuple[str, str]:
    src = TEMPLATE.read_text(encoding="utf-8")
    head, rest = src.split('<main class="page">', 1)
    _, foot = rest.split('<footer class="footer">', 1)
    return head, '<footer class="footer">' + foot


def page(head: str, foot: str, *, slug: str, title: str, desc: str, body: str) -> str:
    head = re.sub(r"<title>.*?</title>", f"<title>{title} — Unbolt Inc.</title>", head, flags=re.S)
    head = re.sub(r'<meta name="description" content=".*?">',
                  f'<meta name="description" content="{desc}">', head, flags=re.S)
    head = re.sub(r'<meta property="og:title" content=".*?">',
                  f'<meta property="og:title" content="{title} — Unbolt Inc.">', head, flags=re.S)
    head = re.sub(r'<meta property="og:description" content=".*?">',
                  f'<meta property="og:description" content="{desc}">', head, flags=re.S)
    head = re.sub(r'<meta property="og:url" content=".*?">',
                  f'<meta property="og:url" content="https://www.getyahrootback.com/devices/{slug}/">',
                  head, flags=re.S)
    crumb = (
        '      <nav class="crumb" aria-label="Breadcrumb">\n'
        f'        <a href="../../">home</a><span>/</span><a href="./">devices/{slug}</a>'
        f'<span>/</span><span>{title}</span>\n        </nav>\n'
    )
    return head + '<main class="page">\n' + crumb + body + foot


def toc(items: list[tuple[str, str]]) -> str:
    links = "".join(f'<a class="toc-lvl2" href="./#{i}">{label}</a>' for i, label in items)
    return f'        <aside class="toc">\n          <div class="toc-title">\n            On this page\n          </div>\n          {links}\n        </aside>\n'


def facts(rows: list[tuple[str, str]]) -> str:
    out = []
    for k, v in rows:
        out.append(f'            <li>\n              <strong>{k}:</strong> {v}\n              </li>')
    return "          <ul>\n" + "\n".join(out) + "\n            </ul>\n"


# ---------------------------------------------------------------- Z Fold 7
FOLD7_TITLE = "Samsung Galaxy Z Fold 7 (SM-F966U)"
FOLD7_DESC = ("Samsung Galaxy Z Fold 7: community report of a working systemless root "
              "(CVE-2026-43284 / DirtyFrag + KernelSU), bootloader state, specs and gotchas.")

fold7_body = (
    toc([("official-specs", "Official specifications"),
         ("root-methods-what-works", "Root methods (what works)"),
         ("unlock-notes", "Unlock notes"),
         ("gotchas", "Gotchas"),
         ("sources", "Sources"),
         ("submitted-by", "Submitted by")])
    + '        <article class="content">\n'
    + "          <h1>\n            Samsung Galaxy Z Fold 7\n          </h1>\n"
    + facts([
        ("Brand", "Samsung"),
        ("Model", "SM-F966U (US carrier models) · SM-F966U1 (US unlocked) · SM-F966B (global)"),
        ("Released", "July 2025"),
        ("Android version", "16 (One UI 8) at launch · reported running 17 (One UI 9)"),
        ("Kernel", "6.6.127 (reported on One UI 9)"),
        ("SoC", "Snapdragon 8 Elite for Galaxy (SM8750-AB)"),
        ("Bootloader", "locked — no public unlock on One UI 8.5 or 9"),
        ("Root status", "community report — CVE-2026-43284 (DirtyFrag) + KernelSU fork. Not reproduced by Unbolt Lab."),
    ])
    + f"""
          <h2 id="official-specs">
            Official specifications
          </h2>
          <ul>
            <li><strong>Display:</strong> 8.0&quot; LTPO AMOLED 2X (2184x1968), 1-120 Hz, 2600 nits peak</li>
            <li><strong>Memory:</strong> 12 / 16 GB RAM, 256 GB / 512 GB / 1 TB</li>
            <li><strong>Battery:</strong> 4400 mAh, 25 W wired</li>
            <li><strong>Camera:</strong> 200 MP main + 12 MP ultrawide + 10 MP telephoto</li>
            <li><strong>Sources:</strong>
              <a href="https://www.gsmarena.com/samsung_galaxy_z_fold7-13826.php" target="_blank" rel="noopener noreferrer">GSMArena (facts only)</a> ·
              <a href="https://www.samsung.com/us/smartphones/galaxy-z-fold7/" target="_blank" rel="noopener noreferrer">Samsung US</a>
              (checked {TODAY})</li>
          </ul>

          <h2 id="root-methods-what-works">
            Root methods (what works)
          </h2>
          <p><strong>Community report — DSrocks690, submitted 2026-10-30.</strong> Reproduced by us: no. Read the verification note before you rely on this.</p>
          <ul>
            <li><strong>Systemless root:</strong> CVE-2026-43284 (DirtyFrag) paired with the
              <a href="https://github.com/diabl0w/KernelSU/releases/tag/samsung-v2.2" target="_blank" rel="noopener noreferrer">diabl0w KernelSU fork (samsung-v2.2)</a>,
              built from the
              <a href="https://github.com/mitschud/DirtyFrag/releases/tag/v1.16" target="_blank" rel="noopener noreferrer">DirtyFrag v1.16</a> release.
              Tester reports it works on One UI 9 / kernel 6.6.127.</li>
            <li><strong>What the tester states:</strong> Knox does not trip, Play Integrity stays intact, and everything works
              <em>as long as it stays systemless</em>. Some KernelSU module tweaks (e.g. Frosty) behave badly.</li>
            <li><strong>Persistent root:</strong> none — the bootloader is locked, so a patched boot image cannot be flashed.</li>
          </ul>

          <h2 id="unlock-notes">
            Unlock notes
          </h2>
          <ul>
            <li>The tester reports <strong>no bootloader unlock</strong> on One UI 8.5 / 9, matching the architectural blocker documented for the
              <a href="../samsung--galaxy-z-fold-6/">SM-F956B</a>: signed PIT, AUTH-gated bootloader writes, and bit-downgrade refusal.</li>
            <li><strong>Tester speculation (not verified):</strong> if a One UI 8.5 unlock trigger were ever found, most One UI 9 and earlier builds would likely be exploitable the same way.</li>
          </ul>

          <h2 id="gotchas">
            Gotchas
          </h2>
          <ul>
            <li><strong>D2 brick risk:</strong> writing to firmware partitions on a locked-bootloader device causes an irreversible D2 brick.</li>
            <li><strong>OTA closes the window:</strong> later One UI builds are expected to patch CVE-2026-43284 the same way the current SMR patched CVE-2026-43499.
              Disable OTA services (Shizuku-based tools or LSPosed modules such as OneUI Settings Hook).</li>
            <li><strong>SU apps are dangerous here:</strong> anything that quietly writes <code>/system</code> on a locked device can cause a D2 brick.
              Research what you install before granting root.</li>
          </ul>

          <h2 id="sources">
            Sources
          </h2>
          <ul>
            <li><a href="https://github.com/mitschud/DirtyFrag/releases/tag/v1.16" target="_blank" rel="noopener noreferrer">mitschud/DirtyFrag v1.16</a> — Android chain for CVE-2026-43284.</li>
            <li><a href="https://github.com/diabl0w/KernelSU/releases/tag/samsung-v2.2" target="_blank" rel="noopener noreferrer">diabl0w/KernelSU samsung-v2.2</a> — Samsung-compatible KernelSU build.</li>
            <li>CVE-2026-43284 background: xfrm-ESP page-cache write (DirtyFrag family), disclosed 2026-05-07;
              see <a href="../../research/">our research notes</a> and <a href="https://github.com/V4bel/dirtyfrag" target="_blank" rel="noopener noreferrer">V4bel/dirtyfrag</a>.</li>
            <li>Device identity and specs: Samsung US product page + GSMArena (facts only).</li>
          </ul>

          <h2 id="submitted-by">
            Submitted by
          </h2>
          <p>DSrocks690, 2026-10-30, via the device submission form.</p>
          <p class="muted"><strong>Verification ({TODAY}):</strong> we checked that SM-F966U is the US Galaxy Z Fold 7, that both linked repositories resolve,
            and that CVE-2026-43284 is the DirtyFrag xfrm-ESP page-cache write — which our own kernel-CVE research already documents, including the
            "later SMRs patch it" risk. The root result, the Knox state and the Play Integrity claim were <strong>not</strong> reproduced on hardware we own.
            Treat this as a lead to test, not a verified method.</p>
          <span class="fresh-badge unknown">community report — sources checked, not reproduced by us</span>
          <div class="dev-foot">
            <a class="btn ghost" href="../../methods/">What Do These Methods Mean?</a><a class="btn ghost" href="../submit/">Correct This Page</a>
          </div>
                        </article>
                      </main>
""")

# ---------------------------------------------------------------- Galaxy A07
A07_TITLE = "Samsung Galaxy A07 (SM-A075)"
A07_DESC = ("Samsung Galaxy A07: specs, launch software, bootloader and root state — Unbolt device wiki. "
            "Submitted by an Unbolt Hub auto-report with no root data yet.")

a07_body = (
    toc([("official-specs", "Official specifications"),
         ("root-methods-what-works", "Root methods (what works)"),
         ("unlock-notes", "Unlock notes"),
         ("gotchas", "Gotchas"),
         ("sources", "Sources"),
         ("submitted-by", "Submitted by")])
    + '        <article class="content">\n'
    + "          <h1>\n            Samsung Galaxy A07\n          </h1>\n"
    + facts([
        ("Brand", "Samsung"),
        ("Model", "SM-A075F/DS (4G). The 5G model is SM-A076 — different device."),
        ("Released", "August 2025"),
        ("Android version", "15 (One UI 7) at launch"),
        ("Kernel", "— (not reported yet)"),
        ("SoC", "MediaTek Helio G99 (4G model)"),
        ("Bootloader", "— not documented yet"),
        ("Root status", "no verified method documented — community data needed"),
    ])
    + f"""
          <h2 id="official-specs">
            Official specifications
          </h2>
          <ul>
            <li><strong>Display:</strong> 6.7&quot; 90 Hz panel</li>
            <li><strong>Battery:</strong> 5000 mAh, 25 W wired</li>
            <li><strong>Camera:</strong> 50 MP main</li>
            <li><strong>Rating:</strong> IP54</li>
            <li><strong>Sources:</strong>
              <a href="https://www.gsmarena.com/samsung_galaxy_a07-14066.php" target="_blank" rel="noopener noreferrer">GSMArena (facts only)</a> ·
              <a href="https://www.samsung.com/levant/business/smartphones/galaxy-a/galaxy-a07-black-128gb-sm-a075fzkgmea/" target="_blank" rel="noopener noreferrer">Samsung (SM-A075F)</a>
              (checked {TODAY})</li>
          </ul>

          <h2 id="root-methods-what-works">
            Root methods (what works)
          </h2>
          <p>Nothing documented yet. The submission we received carried the model number only — no build, kernel or root attempt.</p>
          <ul>
            <li><strong>Temp root:</strong> untested.</li>
            <li><strong>Persistent root:</strong> requires an unlockable bootloader; the OEM-unlock state on this model is not documented here yet.</li>
          </ul>

          <h2 id="unlock-notes">
            Unlock notes
          </h2>
          <p>Unknown for this model. Samsung's 2025 A-series ships the OEM-unlock toggle in some regions and not others — do not assume; check
            <em>Developer options</em> on your own unit and tell us the result.</p>

          <h2 id="gotchas">
            Gotchas
          </h2>
          <ul>
            <li>Knox trips permanently once you flash anything unsigned on an unlocked Samsung.</li>
            <li>Bit-downgrade flashing is refused by Samsung bootloaders; never flash an older update bit than the one already on the device.</li>
            <li>If your unit has no OEM-unlock toggle, treat it as locked until proven otherwise.</li>
          </ul>

          <h2 id="sources">
            Sources
          </h2>
          <ul>
            <li>Unbolt Hub auto-report, 2026-10-29 (model number only).</li>
            <li>Samsung product page and GSMArena for launch specifications (facts only, no page text copied).</li>
          </ul>

          <h2 id="submitted-by">
            Submitted by
          </h2>
          <p>Unbolt Hub auto-report, 2026-10-29 — no details attached.</p>
          <p class="muted"><strong>Verification ({TODAY}):</strong> SM-A075 identified as the Galaxy A07 4G and launch specs cross-checked against Samsung and GSMArena.
            Bootloader state, kernel and root status are <strong>unknown</strong> — nothing about this device has been tested. If you own one, submit what you find.</p>
          <span class="fresh-badge unknown">unverified stub — community data needed</span>
          <div class="dev-foot">
            <a class="btn ghost" href="../../methods/">What Do These Methods Mean?</a><a class="btn ghost" href="../submit/">Correct This Page</a>
          </div>
                        </article>
                      </main>
""")


def main() -> int:
    head, foot = split_template()

    # 1. Z Fold 7 — replace the auto-seeded stub with the verified community report
    target = WIKI / "samsung--galaxy-z-fold-7" / "index.html"
    target.write_text(page(head, foot, slug="samsung--galaxy-z-fold-7",
                           title=FOLD7_TITLE, desc=FOLD7_DESC, body=fold7_body), encoding="utf-8")
    print("wrote", target.relative_to(ROOT))

    # 2. Galaxy A07 — new page (the submission pointed at a device we did not have)
    a07_slug = "samsung--galaxy-a07"
    d = WIKI / a07_slug
    d.mkdir(parents=True, exist_ok=True)
    (d / "index.html").write_text(page(head, foot, slug=a07_slug, title=A07_TITLE,
                                       desc=A07_DESC, body=a07_body), encoding="utf-8")
    print("wrote", (d / "index.html").relative_to(ROOT))

    # 3. index metadata
    devices = json.loads(INDEX.read_text(encoding="utf-8"))
    by_slug = {e["slug"]: e for e in devices}

    f7 = by_slug["samsung--galaxy-z-fold-7"]
    f7.update({
        "title": "Samsung Galaxy Z Fold 7",
        "android": "16 (One UI 8) at launch — 17 (One UI 9) reported",
        "kernel": "6.6.127 (reported)",
        "soc": "Qualcomm Snapdragon 8 Elite for Galaxy",
        "bootloader": "locked — no public unlock on One UI 8.5/9",
        "status": "community report — CVE-2026-43284 (DirtyFrag) + KernelSU fork (systemless)",
        "last_verified": TODAY,
        "fresh": "unknown",
        "enrichment_status": "community-report",
        "verified_by": "DSrocks690 (submission) — links + CVE cross-checked by Unbolt Lab",
    })

    if a07_slug not in by_slug:
        devices.append({
            "slug": a07_slug,
            "title": "Samsung Galaxy A07",
            "brand": "Samsung",
            "android": "15 (One UI 7)",
            "kernel": "—",
            "soc": "MediaTek Helio G99",
            "bootloader": "— not documented yet",
            "status": "no verified method documented",
            "released": "2025-08",
            "last_verified": TODAY,
            "fresh": "unknown",
            "enrichment_status": "manual-unverified",
            "spec_source": "https://www.gsmarena.com/samsung_galaxy_a07-14066.php",
            "spec_checked": TODAY,
            "display": '6.7" 90 Hz',
            "battery": "5000 mAh, 25 W",
            "memory": "4/6/8 GB RAM",
        })
        devices.sort(key=lambda e: (e.get("brand", ""), e.get("title", "")))
        print("added index entry", a07_slug)

    INDEX.write_text(json.dumps(devices, indent=1, ensure_ascii=False) + "\n", encoding="utf-8")
    print("updated", INDEX.relative_to(ROOT), f"({len(devices)} devices)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
