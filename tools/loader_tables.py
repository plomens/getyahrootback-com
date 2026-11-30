#!/usr/bin/env python3
"""Compact, grouped tables for the downloads page.

The EDL cards were too long: 26 full cards meant scrolling past everything to
reach the one file you wanted. These helpers render one row per file instead,
grouped by device family, with the key, size, hash and live download count on
the line.

Kept in its own module so `build-loaders.py` stays readable.
"""
from __future__ import annotations

FAMILIES = [
    ("fold", "galaxy z fold"),
    ("flip", "galaxy z flip"),
    ("s-series", "galaxy s"),
    ("other", "everything else"),
]


def family_of(entry: dict) -> str:
    device = entry.get("device", "")
    if "Fold" in device:
        return "fold"
    if "Flip" in device:
        return "flip"
    if "S2" in device:
        return "s-series"
    return "other"


def downloads_table(loaders: list[dict], root_label, human_size, short_hash, container_label) -> str:
    """One row per file, grouped by family. No cards, no repeated verify blocks."""
    out: list[str] = []
    for key, title in FAMILIES:
        rows = [e for e in loaders if family_of(e) == key]
        if not rows:
            continue
        plural = "" if len(rows) == 1 else "s"
        out.append(f'        <div class="dl-group" id="dl-{key}">{title} · {len(rows)} file{plural}</div>')
        out.append(
            '        <div class="m-table-wrap">\n'
            f'          <table class="m-table" aria-label="{title} loaders">\n'
            '            <thead>\n'
            '              <tr>\n'
            '                <th scope="col">model</th>\n'
            '                <th scope="col">key</th>\n'
            '                <th scope="col">size</th>\n'
            '                <th scope="col">SHA-256</th>\n'
            '                <th scope="col">downloads</th>\n'
            '                <th scope="col">file</th>\n'
            '              </tr>\n'
            '            </thead>\n'
            '            <tbody>'
        )
        for e in sorted(rows, key=lambda x: (x["model"], x.get("variant", ""))):
            variant = (" · " + e["variant"]) if e.get("variant") else ""
            also = (" · also " + ", ".join(e["also"])) if e.get("also") else ""
            note = f'{e["device"]}{variant}{also}'
            out.append(
                '              <tr>\n'
                f'                <td data-label="model"><span class="m-brand">{e["model"]}</span><br>'
                f'<span class="m-note">{note}</span></td>\n'
                f'                <td data-label="key"><code>{root_label(e)}</code><br>'
                f'<span class="m-note">{short_hash(e["root_der_sha384"])}</span></td>\n'
                f'                <td data-label="size">{human_size(e["size"])}<br>'
                f'<span class="m-note">{e["size"]:,} B</span></td>\n'
                '                <td data-label="sha-256">\n'
                '                  <details class="fhash">\n'
                f'                    <summary><code>{short_hash(e["sha256"])}</code></summary>\n'
                f'                    <code>{e["sha256"]}</code>\n'
                '                  </details>\n'
                '                </td>\n'
                f'                <td data-label="downloads"><span data-dl="{e["file"]}">—</span></td>\n'
                f'                <td data-label="file"><a href="/downloads/{e["file"]}" download>Download</a><br>'
                f'<span class="m-note">{container_label(e)}</span></td>\n'
                '              </tr>'
            )
        out.append('            </tbody>\n          </table>\n        </div>')
    return "\n".join(out)
