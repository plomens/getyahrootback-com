#!/usr/bin/env python3
"""Fail fast when a file in public/ would break `wrangler deploy`.

Cloudflare Workers rejects any single asset over 25 MiB, but the failure only
shows up *after* the whole bundle has been prepared, with a message that names
the file but not the fix. This runs as part of the build command instead, so an
oversized file stops the deploy immediately with a usable explanation.

Files listed in public/.assetsignore are skipped (they are served from R2), and
that is validated too: an excluded file that is *not* in the worker's R2 map is
a 404 waiting to happen, so it is reported as an error.
"""
from __future__ import annotations

import fnmatch
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PUBLIC = ROOT / "public"
IGNORE = PUBLIC / ".assetsignore"
WORKER = ROOT / "src" / "index.js"
LIMIT = 25 * 1024 * 1024          # hard Cloudflare asset limit
WARN = 20 * 1024 * 1024           # getting close — worth knowing


def patterns() -> list[str]:
    if not IGNORE.is_file():
        return []
    out = []
    for line in IGNORE.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if line and not line.startswith("#"):
            out.append(line)
    return out


def human(n: int) -> str:
    return f"{n / 1048576:.1f} MiB"


def r2_keys() -> set[str]:
    """Paths the worker serves from the R2 binding (so an excluded asset is a duplicate)."""
    try:
        src = WORKER.read_text(encoding="utf-8")
    except OSError:
        return set()
    block = re.search(r"(?:var|const|let)\s+R2_DOWNLOADS\s*=\s*\{(.*?)\n\s*\};", src, re.S)
    if not block:
        return set()
    return set(re.findall(r'"(downloads/[^"]+)"\s*:', block.group(1)))


def main() -> int:
    if not PUBLIC.is_dir():
        print("check-assets: public/ not found", file=sys.stderr)
        return 1

    ignored = patterns()
    covered = lambda rel: any(fnmatch.fnmatch(rel, p) for p in ignored)
    r2 = r2_keys()

    oversize: list[tuple[int, str]] = []
    near: list[tuple[int, str]] = []
    for path in PUBLIC.rglob("*"):
        if not path.is_file():
            continue
        size = path.stat().st_size
        if size <= WARN:
            continue
        rel = path.relative_to(PUBLIC).as_posix()
        if size > LIMIT:
            oversize.append((size, rel))
        else:
            near.append((size, rel))

    errors: list[str] = []
    for size, rel in sorted(oversize, reverse=True):
        if covered(rel):
            if rel not in r2:
                errors.append(
                    f"{rel} ({human(size)}) is excluded from the upload but is NOT in the "
                    f"worker's R2_DOWNLOADS map — visitors would get a 404. Add it to "
                    f"src/index.js R2_DOWNLOADS or delete the file."
                )
            continue
        errors.append(
            f"{rel} is {human(size)} — over the 25 MiB Workers asset limit.\n"
            f"    Fix: move it out of public/ and serve it from R2 (add it to R2_DOWNLOADS\n"
            f"    in src/index.js, upload with `npx wrangler r2 object put`), or add the path\n"
            f"    to public/.assetsignore if it is already in the bucket."
        )

    if errors:
        print("check-assets: refusing to deploy\n", file=sys.stderr)
        for e in errors:
            print("  ✘ " + e, file=sys.stderr)
        return 1

    for size, rel in sorted(near, reverse=True):
        tag = "already excluded (R2)" if covered(rel) else "not excluded — next size bump will break deploys"
        print(f"check-assets: note — {rel} is {human(size)}, {tag}")

    print(f"check-assets: ok ({len(oversize)} over-limit file(s), all covered by .assetsignore)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
