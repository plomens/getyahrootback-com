#!/usr/bin/env python3
"""Build public/packs/catalogue.json from the signed packs on the site.

Every pack is checked before it is listed: schema ubpack/1, a valid signature from a key this
build trusts, and a hash/size computed from the file itself (never copied from the filename).
A bad pack is skipped with a warning rather than published as if it were fine.

The validator is shared with the studio app at ~/unbolt-dev/tools/ubpack_sign.py so a pack that
passes here is the same pack the phone will accept.
"""

from __future__ import annotations

import datetime as dt
import hashlib
import json
import re
import struct
import sys
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PACKS = ROOT / "public" / "packs"
OUT = PACKS / "catalogue.json"
SOURCE = Path.home() / "unbolt-dev" / "tools"
KEYS = Path.home() / "unbolt-dev" / "spec" / "pack-keys.json"

sys.path.insert(0, str(SOURCE))
try:
    import ubpack_sign as signer
except ImportError as exc:  # pragma: no cover - deploy-time guard
    raise SystemExit(f"cannot load the shared pack validator from {SOURCE}: {exc}") from exc


def describe(pack: Path) -> dict | None:
    try:
        with zipfile.ZipFile(pack) as zf:
            manifest = json.loads(zf.read("manifest.json").decode("utf-8"))
    except Exception as exc:
        print(f"skip    {pack.name}: no readable manifest ({exc})")
        return None
    if manifest.get("schema") != "ubpack/1":
        print(f"skip    {pack.name}: schema is not ubpack/1")
        return None

    status, detail = signer.verify_pack(pack, signer.load_keys(KEYS))
    if status == "invalid":
        print(f"skip    {pack.name}: {detail}")
        return None
    # unsigned local packs are fine in a folder, but never in the public catalogue: the whole
    # point of the website list is that the reader can tell who published a file.
    if status != "valid":
        print(f"skip    {pack.name}: not signed by a trusted key ({detail})")
        return None

    data = pack.read_bytes()
    # Featured is a display hint only; the verifier never treats it as a trust signal.
    FEATURED = {"com.unbolt.pack.aurora-glass"}
    return {
        "id": manifest.get("id", ""),
        "name": manifest.get("name", pack.stem),
        "version": manifest.get("version", ""),
        "author": manifest.get("author", ""),
        "file": pack.name,
        "sha256": hashlib.sha256(data).hexdigest(),
        "bytes": len(data),
        "signature": status,
        "signatureKey": detail.removeprefix("signed by "),
        "featured": manifest.get("id", "") in FEATURED,
        "description": manifest.get("description", ""),
        "tags": manifest.get("tags", []),
        "preview": ("previews/" + manifest.get("id", "").rsplit(".", 1)[-1] + ".png")
                    if "preview.png" in zipfile.ZipFile(pack).namelist() else "",
    }


def main() -> int:
    if not PACKS.is_dir():
        print(f"no packs directory at {PACKS}")
        return 0
    entries = []
    preview_dir = PACKS / "previews"
    preview_dir.mkdir(exist_ok=True)
    for pack in sorted(PACKS.glob("*.ubpack")):
        entry = describe(pack)
        if entry:
            entries.append(entry)
            try:
                target_preview = preview_dir / Path(entry["preview"]).name
                # A device-rendered preview wins; only fall back to the pack's own mock image.
                if entry["preview"] and not target_preview.exists():
                    with zipfile.ZipFile(pack) as zf:
                        if "preview.png" in zf.namelist():
                            target_preview.write_bytes(zf.read("preview.png"))
            except Exception as exc:
                print(f"note    no preview for {pack.name}: {exc}")
            print(f"list    {pack.name} — {entry['id']} {entry['version']} ({entry['bytes']} B)")

    # One id+version may only be listed once; newest file wins.
    best: dict[tuple[str, str], dict] = {}
    for entry in entries:
        key = (entry["id"], entry["version"])
        if key not in best or entry["bytes"] > best[key]["bytes"]:
            best[key] = entry
    entries = sorted(best.values(), key=lambda e: e["name"].lower())

    # Trusted signers are published as ids only; public keys stay in the repo. A community
    # key is added here only after out-of-band identity review.
    signers = {"unbolt-2026": "Unbolt Inc."}
    community = Path.home() / "unbolt-dev" / "spec" / "community-keys.json"
    try:
        for item in json.loads(community.read_text()).get("signers", []):
            if isinstance(item, dict) and item.get("keyId"):
                signers[item["keyId"]] = item.get("name", "community signer")
    except Exception:
        pass
    doc = {
        "schema": "ubpack-catalogue/1",
        "updated": dt.datetime.fromtimestamp(
            max((x.stat().st_mtime for x in PACKS.glob("*.ubpack")), default=0),
            dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "signers": signers,
        "packs": entries,
    }
    OUT.write_text(json.dumps(doc, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"wrote   {OUT} ({len(entries)} pack(s))")
    render_page(doc)
    return 0


def render_page(doc: dict) -> None:
    """Human-facing shelf next to the machine-readable catalogue; same data, no second source."""
    def esc(value) -> str:
        return (str(value).replace("&", "&amp;").replace("<", "&lt;")
                .replace(">", "&gt;").replace('"', "&quot;"))

    def png_size(rel: str) -> tuple[int, int]:
        """Intrinsic size from the PNG header, so the card image cannot shift layout."""
        try:
            raw = (PACKS / rel).read_bytes()[:24]
            if raw[:8] == b"\x89PNG\r\n\x1a\n" and raw[12:16] == b"IHDR":
                return struct.unpack(">II", raw[16:24])
        except OSError:
            pass
        return (1, 1)

    cards = []
    for e in doc["packs"]:
        badge = '<span class="tag">featured</span>' if e.get("featured") else ""
        tags = " ".join('<span class="tag">' + esc(t) + "</span>" for t in e.get("tags", [])[:3])
        preview = ""
        if e.get("preview"):
            w, h = png_size(e["preview"])
            preview = ('<img class="cover" src="' + esc(e["preview"]) + '" alt=""'
                       + f' width="{w}" height="{h}" loading="lazy">')
        cards.append(
            '<article class="pack">' +
            preview +
            '<h2>' + esc(e["name"]) + ' <span class="tag">v' + esc(e["version"]) + "</span>" + badge +
            "</h2><p>" + esc(e.get("description", "")) + "</p>" +
            '<p class="meta">' + esc(e["author"]) + " · signed by " + esc(e["signatureKey"]) +
            " · " + str(e["bytes"]) + " B · sha256 " + esc(e["sha256"][:16]) + "…</p>" +
            '<p class="tags">' + tags + "</p>" +
            '<a class="btn" href="' + esc(e["file"]) + '">Download .ubpack</a>' +
            "</article>")
    # Reuse the site's own shell so this shelf has the same dock, header, footer,
    # CSP, cache-busted CSS and scripts as every other page. Only the article body
    # is ours; the shell has one source of truth.
    donor = (ROOT / "public" / "journeys" / "design-packs" / "index.html").read_text(encoding="utf-8")
    m = re.search(r'(<main class="page[^"]*" id="main-content">).*?(</main>)', donor, re.S)
    if not m:
        raise SystemExit("shell donor has no <main class=page>; refusing to emit a one-off page")
    inner = (
        '<nav class="crumb" aria-label="Breadcrumb"><a href="/">home</a><span>/</span>'
        '<a href="/journeys/design-packs/">design packs</a><span>/</span><span>shelf</span></nav>\n'
        '<h1>Design packs</h1>\n'
        '<p class="muted">Real packs for the Unbolt suite. Every file is signed and its SHA-256 is\n'
        '  published below; Hub checks both before it appears in your shelf.</p>\n'
        '<p class="muted">catalogue updated __UPDATED__ · __COUNT__ pack(s)</p>\n'
        '<div class="cards">' + "\n".join(cards) + "</div>\n"
        '<p class="muted small">Repo files: <a href="/unbolt/repo/">Unbolt module repo</a>'
        ' (Bolt covers, inner packs, module index).</p>\n'
        '<section class="page-next" aria-label="Next">\n'
        '  <h2>Next</h2>\n'
        '  <p><a href="/journeys/">journeys</a> · <a href="/downloads/">downloads</a> · '
        '<a href="/start/">start here</a></p>\n'
        '</section>\n'
        '</article>\n'
    )
    inner = (inner.replace("__UPDATED__", esc(doc.get("updated", "unknown")))
                  .replace("__COUNT__", str(len(doc["packs"]))))
    html = donor[:m.start()] + m.group(1) + '\n<article class="content">\n' + inner + m.group(2) + donor[m.end():]
    html = re.sub(r"<title>[^<]*</title>", "<title>Design packs — Unbolt Inc.</title>", html, count=1)
    html = re.sub(r'<meta name="description" content="[^"]*">',
                  '<meta name="description" content="Signed Unbolt design packs for the suite, each with its published SHA-256 and signature key.">',
                  html, count=1)
    html = re.sub(r'(<link rel="canonical" href=")[^"]*(")',
                  r'\1https://www.getyahrootback.com/packs/\2', html, count=1)
    html = html.replace("</head>", '<link rel="stylesheet" href="/packs/packs.css">\n</head>', 1)
    (PACKS / "index.html").write_text(html, encoding="utf-8")
    print(f"wrote   {PACKS / 'index.html'}")


if __name__ == "__main__":
    sys.exit(main())
