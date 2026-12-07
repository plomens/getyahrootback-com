#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-3.0-or-later
# Copyright 2026, Unbolt Inc.

"""Render real pack previews from each pack's own tokens.

The old previews were phone mock-ups: a 09:41 status bar in a black frame, scaled
into a card — they showed nothing about the pack and read as broken images. This
draws what the pack actually is: its background ramp, its accent ramp, a sample
card at the pack's own corner radius, and the name set in its text colour.

    tools/build_pack_previews.py [--packs public/packs] [--size 1024x576]
"""
from __future__ import annotations

import argparse
import io
import json
import zipfile
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent


def colour(value: str, fallback: str = "#101828") -> tuple[int, int, int]:
    raw = (value or "").strip().lstrip("#")
    if len(raw) == 8:
        raw = raw[:6]
    if len(raw) != 6:
        raw = fallback.lstrip("#")
    return tuple(int(raw[i:i + 2], 16) for i in (0, 2, 4))


def ramp(a, b, t: float):
    return tuple(round(a[i] + (b[i] - a[i]) * t) for i in range(3))


def tokens_of(pack: Path) -> dict:
    with zipfile.ZipFile(pack) as zf:
        return json.loads(zf.read("tokens.json").decode("utf-8"))


def font(size: int):
    for candidate in ("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
                      "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"):
        if Path(candidate).exists():
            return ImageFont.truetype(candidate, size)
    return ImageFont.load_default()


def render(name: str, tokens: dict, size: tuple[int, int]) -> bytes:
    w, h = size
    bg = colour(tokens.get("bg", "#0b1020"))
    surface = colour(tokens.get("surface", "#141a2e"))
    surface_alt = colour(tokens.get("surface_alt", "#171e36"))
    text = colour(tokens.get("text", "#e8ecff"))
    dim = colour(tokens.get("dim", "#9aa6cc"))

    img = Image.new("RGB", size, bg)
    d = ImageDraw.Draw(img, "RGBA")

    # Diagonal wash: the pack's two surfaces, so the card reads as a material.
    for y in range(h):
        t = y / max(1, h - 1)
        d.line([(0, y), (w, y)], fill=ramp(surface, bg, t * 0.9))
    for x in range(w):
        t = x / max(1, w - 1)
        if t > 0.45:
            d.line([(x, 0), (x, h)], fill=(*surface_alt, int(70 * (t - 0.45) / 0.55)))

    # Sample card at the pack's own radius.
    radius = int(str(tokens.get("radius", "18")).isdigit() and int(tokens["radius"]) or 18)
    radius = max(6, min(radius * 3, h // 3))
    pad = int(w * 0.07)
    card = [pad, int(h * 0.24), w - pad, int(h * 0.78)]
    d.rounded_rectangle(card, radius=radius, fill=(*surface_alt, 235),
                        outline=(*colour(tokens.get("line", "#2a3559")), 255), width=2)

    # Accent ramp: six chips from the pack's own accent tokens.
    accents = [colour(tokens.get(f"accent_{i}", "#4f7dff")) for i in range(1, 7)]
    chip = int(w * 0.052)
    gap = int(chip * 0.35)
    total = len(accents) * chip + (len(accents) - 1) * gap
    x = (w - total) // 2
    y = int(h * 0.66)
    for c in accents:
        d.rounded_rectangle([x, y, x + chip, y + chip], radius=chip // 3, fill=(*c, 255))
        x += chip + gap

    # Name and the two surface values, set in the pack's text colour.
    title_font = font(int(h * 0.105))
    small = font(int(h * 0.052))
    tw = d.textlength(name, font=title_font)
    d.text(((w - tw) / 2, int(h * 0.33)), name, font=title_font, fill=(*text, 255))
    sub = "radius %d · %s" % (radius // 3, tokens.get("mode", "dark"))
    sw = d.textlength(sub, font=small)
    d.text(((w - sw) / 2, int(h * 0.47)), sub, font=small, fill=(*dim, 255))

    out = io.BytesIO()
    img.save(out, format="PNG", optimize=True)
    return out.getvalue()


def main() -> int:
    ap = argparse.ArgumentParser(description="Render pack previews from pack tokens")
    ap.add_argument("--packs", default=str(ROOT / "public" / "packs"))
    ap.add_argument("--size", default="1024x576")
    args = ap.parse_args()

    packs = Path(args.packs)
    out_dir = packs / "previews"
    out_dir.mkdir(exist_ok=True)
    w, h = (int(v) for v in args.size.lower().split("x"))
    made = 0
    for pack in sorted(packs.glob("*.ubpack")):
        try:
            tokens = tokens_of(pack)
            with zipfile.ZipFile(pack) as zf:
                manifest = json.loads(zf.read("manifest.json").decode("utf-8"))
        except Exception as exc:
            print("skip   %s (%s)" % (pack.name, exc))
            continue
        name = manifest.get("name") or pack.stem
        target = out_dir / (pack.stem + ".png")
        target.write_bytes(render(name, tokens, (w, h)))
        print("drew   %s — %s" % (target.name, name))
        made += 1
    print("previews: %d" % made)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
