#!/usr/bin/env python3
"""Build public/assets/versions.json (schema 3) from versions.meta.json + downloads.

Schema 3 keeps every schema-1/2 field (tools.<key>.version / apkVersion / exe / deb /
notes) so existing updaters keep working, and adds:
  schema, updated, channel, channels, ecosystemApi, per-artifact SHA-256/size and srcTarball.

Usage:
  python3 tools/build_versions.py           # write
  python3 tools/build_versions.py --check   # exit 1 if the file is stale
"""
from __future__ import annotations

import hashlib
import json
import sys
from datetime import datetime, timezone
from pathlib import Path

SITE = Path(__file__).resolve().parent.parent
PUBLIC = SITE / "public"
META = SITE / "tools" / "versions.meta.json"
OUT = PUBLIC / "assets" / "versions.json"


def sha256_of(path: Path) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as fh:
        for chunk in iter(lambda: fh.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def artifact(rel: str, pinned: dict | None = None) -> dict:
    """Resolve one artifact.

    Files normally live in public/downloads. A few large artifacts (the 2.4.0
    deb, the 0.5.0 Hub APK, the 0.2.13 PolyQon APK) are served from KV by the
    worker and are not committed to public/, so meta may pin their size+md5.
    Optional signature fields (signature, sigKeyId) are carried through when
    present in meta; they are NOT generated here (owner-gated signing).
    """
    path = PUBLIC / rel
    pinned_ok = bool(pinned and "size" in pinned and "sha256" in pinned)
    extra: dict = {}
    if pinned:
        if pinned.get("signature"):
            extra["signature"] = str(pinned["signature"])
        if pinned.get("sigKeyId") or pinned.get("sig_key_id"):
            extra["sigKeyId"] = str(pinned.get("sigKeyId") or pinned.get("sig_key_id"))

    if pinned and pinned.get("url"):
        out = {"url": pinned["url"], "size": int(pinned["size"]), "sha256": str(pinned["sha256"])}
        out.update(extra)
        return out
    # a "kv": true artifact is authoritative in KV even if a local copy exists
    if path.exists() and not (pinned_ok and pinned.get("kv")):
        out = {
            "url": "/" + rel.replace("\\", "/"),
            "size": path.stat().st_size,
            "sha256": sha256_of(path),
        }
        out.update(extra)
        return out
    if pinned_ok:
        out = {
            "url": "/" + rel.replace("\\", "/"),
            "size": int(pinned["size"]),
            "sha256": str(pinned["sha256"]),
        }
        out.update(extra)
        return out
    raise SystemExit(f"missing artifact: {rel} (not in public/ and no pinned size+md5)")


def latest_mtime(meta: dict) -> float:
    stamps = [META.stat().st_mtime]
    for spec in meta["tools"].values():
        for key in ("apk", "deb"):
            item = spec.get(key)
            if item and item.get("file"):
                path = PUBLIC / item["file"]
                if path.exists():
                    stamps.append(path.stat().st_mtime)
    return max(stamps)


def build() -> dict:
    meta = json.loads(META.read_text(encoding="utf-8"))
    tools: dict[str, dict] = {}
    for name, spec in meta["tools"].items():
        if "withheld" in spec:
            continue
        entry: dict = {
            "version": spec["version"],
            "notes": spec.get("notes", ""),
        }
        if spec.get("srcTarball"):
            entry["srcTarball"] = spec["srcTarball"]
        if spec.get("desktopVersion"):
            entry["desktopVersion"] = spec["desktopVersion"]
        # What's-new bullets are part of the human-facing manifest (the apps and
        # the downloads page both read them), so carry them through.
        if spec.get("whatsNew"):
            entry["whatsNew"] = spec["whatsNew"]
        if "apk" in spec:
            a = artifact(spec["apk"]["file"], spec["apk"])
            entry.update({"apk": a["url"], "apkVersion": spec["apk"]["version"],
                          "apkSize": a["size"], "apkSha256": a["sha256"]})
            if a.get("signature"):
                entry["apkSignature"] = a["signature"]
            if a.get("sigKeyId"):
                entry["apkSigKeyId"] = a["sigKeyId"]
            if spec["apk"].get("signerSha256"):
                entry["apkSignerSha256"] = spec["apk"]["signerSha256"]
        for key in ("deb", "exe"):
            if key in spec:
                a = artifact(spec[key].get("file", ""), spec[key])
                entry.update({key: a["url"], f"{key}Size": a["size"], f"{key}Sha256": a["sha256"]})
                if a.get("signature"):
                    entry[f"{key}Signature"] = a["signature"]
                if a.get("sigKeyId"):
                    entry[f"{key}SigKeyId"] = a["sigKeyId"]
        tools[name] = entry
    out = {
        "schema": 3,
        "ecosystemApi": meta.get("ecosystemApi", 1),
        "channel": meta.get("channel", "stable"),
        "channels": [meta.get("channel", "stable")],
        "updated": datetime.fromtimestamp(latest_mtime(meta), timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        # One ecosystem-wide notice every app can render (in-app banner).
        # Apps that do not understand it ignore the key; nothing breaks.
        **({"announcement": meta["announcement"]} if meta.get("announcement") else {}),
        "tools": tools,
    }
    # Optional manifest-level signature fields (owner-gated). Consumers must fail
    # closed when a signature is present but no trusted key is configured.
    for k in ("manifestSignature", "manifestSigKeyId", "signature", "sigKeyId", "sig_key_id"):
        if meta.get(k):
            out[k] = meta[k]
    return out


def main(argv: list[str]) -> int:
    data = build()
    text = json.dumps(data, indent=2, sort_keys=False) + "\n"
    if "--check" in argv:
        current = OUT.read_text(encoding="utf-8") if OUT.exists() else ""
        # updated changes every run; compare everything else
        cur = json.loads(current) if current else {}
        cur.pop("updated", None)
        new = dict(data)
        new.pop("updated", None)
        if cur != new:
            print("STALE: versions.json does not match meta/downloads")
            return 1
        print("versions.json up to date")
        return 0
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(text, encoding="utf-8")
    print(f"wrote {OUT.relative_to(SITE)} — {len(data['tools'])} tools")
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
