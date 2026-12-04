#!/usr/bin/env python3
"""Sign the published update manifest (versions.json) with minisign.

The desktop apps verify this signature over the manifest's canonical bytes
(JSON with sorted keys, compact separators, signature fields removed) before
they trust any version, hash or URL in it. Without the signature a manifest is
just a document from whatever host answered the request.

Usage:
    python3 tools/sign_versions.py            # sign public/assets/versions.json in place
    python3 tools/sign_versions.py --check    # verify the published signature
    python3 tools/sign_versions.py --key PATH # override the minisign secret key
"""
from __future__ import annotations

import json
import os
import pathlib
import subprocess
import sys
import tempfile

ROOT = pathlib.Path(__file__).resolve().parent.parent
MANIFEST = ROOT / "public" / "assets" / "versions.json"
DEFAULT_KEY = pathlib.Path.home() / ".config/unbolt/signing/update-manifest.minisign.key"
TRUSTED = pathlib.Path.home() / ".config/unbolt/signing/update-trusted-keys.json"

SIG_FIELDS = ("manifestSignature", "manifestSigKeyId", "manifestSignatureAlg")


def canonical(body: dict) -> bytes:
    return json.dumps(body, sort_keys=True, separators=(",", ":"), ensure_ascii=False).encode("utf-8")


def key_id() -> str:
    try:
        data = json.loads(TRUSTED.read_text())
        keys = data.get("keys") or data
        if isinstance(keys, dict) and keys:
            return sorted(keys)[0]
    except Exception:
        pass
    return "unbolt-update-2026-12-primary"


def sign(manifest: pathlib.Path, key: pathlib.Path) -> int:
    doc = json.loads(manifest.read_text())
    body = {k: v for k, v in doc.items() if k not in SIG_FIELDS}
    payload = canonical(body)
    with tempfile.TemporaryDirectory() as tmp:
        msg = pathlib.Path(tmp) / "versions.json"
        sig = pathlib.Path(tmp) / "versions.minisig"
        msg.write_bytes(payload)
        import os
        epoch = os.environ.get("SOURCE_DATE_EPOCH")
        trusted = ("timestamp:%s\tfile:versions.json\thashed" % epoch) if epoch else None
        cmd = ["minisign", "-S", "-s", str(key), "-m", str(msg), "-x", str(sig)]
        if trusted:
            cmd += ["-t", trusted]
        run = subprocess.run(cmd, capture_output=True, text=True)
        if run.returncode != 0:
            print("minisign failed:", (run.stderr or run.stdout).strip()[:300])
            return 1
        # minisign needs the whole file (comment, signature, trusted comment,
        # global signature) to verify, so the manifest carries it verbatim.
        signature = sig.read_text().strip()
        if not signature:
            print("minisign produced no signature")
            return 1

    out = dict(body)
    out["manifestSignature"] = signature
    out["manifestSigKeyId"] = key_id()
    out["manifestSignatureAlg"] = "minisign"
    manifest.write_text(json.dumps(out, indent=2) + "\n")
    print(f"signed {manifest.relative_to(ROOT)} as {out['manifestSigKeyId']} (minisign)")
    return 0


def check(manifest: pathlib.Path) -> int:
    doc = json.loads(manifest.read_text())
    sig = doc.get("manifestSignature") or ""
    kid = doc.get("manifestSigKeyId") or ""
    if not sig or not kid:
        print("manifest is unsigned")
        return 1
    body = {k: v for k, v in doc.items() if k not in SIG_FIELDS}
    payload = canonical(body)
    with tempfile.TemporaryDirectory() as tmp:
        msg = pathlib.Path(tmp) / "versions.json"
        sigf = pathlib.Path(tmp) / "versions.minisig"
        msg.write_bytes(payload)
        sigf.write_text(sig if sig.endswith("\n") else sig + "\n")
        run = subprocess.run(
            ["minisign", "-V", "-p", str(TRUSTED_MINISIGN_PUB), "-m", str(msg), "-x", str(sigf)],
            capture_output=True, text=True,
        )
    if run.returncode != 0:
        print("signature invalid:", (run.stderr or run.stdout).strip()[:300])
        return 1
    print(f"manifest signature OK ({kid})")
    return 0


TRUSTED_MINISIGN_PUB = pathlib.Path.home() / ".config/unbolt/signing/update-manifest.minisign.pub"


def main() -> int:
    key = DEFAULT_KEY
    if "--key" in sys.argv:
        key = pathlib.Path(sys.argv[sys.argv.index("--key") + 1])
    if "--check" in sys.argv:
        return check(MANIFEST)
    if not key.exists():
        print("secret key missing:", key)
        return 1
    return sign(MANIFEST, key)


if __name__ == "__main__":
    os.umask(0o022)
    raise SystemExit(main())
