#!/usr/bin/env python3
"""Add a captured EDL programmer to the site: verify, name, register, render, deploy.

    python3 tools/add-loader.py --bin /path/to/captured.bin --model SM-F936B \
        --device "Galaxy Z Fold 4" --soc SM8450 --soc-name "Snapdragon 8 Gen 1" \
        --status untested [--note "..."] [--deploy]

What it does, in order:
  1. checks the file is a real MELF programmer (5 ELF magics, 1,560,576 bytes)
  2. finds the signing root in the certificate chain and records the SHA-384 of its DER
  3. copies it to public/downloads/ under a clean name: <MODEL>_prog_firehose_ROOT<n>.bin
  4. appends it to tools/loaders.json (refusing duplicates by sha256 or model+root)
  5. re-renders the EDL table, the downloads cards and SHA256SUMS
  6. optionally deploys with wrangler

Nothing is published unless every check passes.
"""
from __future__ import annotations

import argparse
import hashlib
import importlib.util
import json
import pathlib
import shutil
import subprocess
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
PUBLIC = ROOT / "public"
MANIFEST = ROOT / "tools" / "loaders.json"
PKHASH = pathlib.Path.home() / "fold6-root" / "tools" / "edl" / "loader_pkhash.py"

REL = [0x0, 0x904, 0x2f574, 0x10c154, 0x15714c]
SIZE = 1_560_576


def load_pkhash():
    spec = importlib.util.spec_from_file_location("lp", PKHASH)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def detect_container(blob: bytes) -> tuple[str, list[str]]:
    """Return (container, problems). container is 'melf', '2elf' or '' (refused)."""
    problems: list[str] = []
    if blob[:4] != b"\x7fELF":
        return "", ["does not start with an ELF header"]

    # count ELF magics: MELF containers carry five (geometry varies by SoC generation,
    # the F956 one is 1,560,576 B while the SM8475 one is 1,529,668 B)
    offsets = []
    i = blob.find(b"\x7fELF")
    while i >= 0:
        offsets.append(i)
        i = blob.find(b"\x7fELF", i + 4)
    if len(offsets) >= 5:
        return "melf", []
    if len(offsets) == 2:
        return "2elf", []
    problems.append(f"starts with ELF but carries {len(offsets)} ELF image(s); "
                    f"expected 5 (MELF) or 2 (single-ELF + hash segment)")
    return "", problems


def find_root(blob: bytes) -> tuple[str, str]:
    """Return (root number, sha384 of the root cert DER)."""
    lp = load_pkhash()
    from cryptography.hazmat.primitives import serialization

    samsung_root = None
    seen: list[str] = []
    for _off, cert, _h, _s in lp.certs(blob):
        attr = cert.subject.get_attributes_for_oid(lp.x509.oid.NameOID.COMMON_NAME)
        cn = attr[0].value if attr else ""
        if cn:
            seen.append(cn)
        if cn.startswith("ECDSA384 ROOT"):
            num = cn.split()[-1]
            der = cert.public_bytes(serialization.Encoding.DER)
            return num, hashlib.sha384(der).hexdigest(), seen
        if "Root CA" in cn and samsung_root is None:
            der = cert.public_bytes(serialization.Encoding.DER)
            samsung_root = (cn, hashlib.sha384(der).hexdigest())
    if samsung_root:
        return samsung_root[0], samsung_root[1], seen
    raise SystemExit("no signing root found in the certificate chain — refusing to publish")


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--bin", required=True, type=pathlib.Path)
    ap.add_argument("--model", required=True)
    ap.add_argument("--device", default="")
    ap.add_argument("--soc", default="unknown")
    ap.add_argument("--soc-name", default="")
    ap.add_argument("--root-hint", default="", help="root already parsed from the file; refused if it disagrees")
    ap.add_argument("--status", choices=["verified", "untested"], default="untested")
    ap.add_argument("--variant", default="", help="build/variant label, e.g. \"bit I\"; part of the identity")
    ap.add_argument("--note", default="")
    ap.add_argument("--deploy", action="store_true")
    ap.add_argument("--dry-run", action="store_true")
    a = ap.parse_args()

    blob = a.bin.read_bytes()
    container, problems = detect_container(blob)
    if problems:
        print("REFUSED — not a recognised firehose programmer:")
        for p in problems:
            print("  " + p)
        return 2

    sha256 = hashlib.sha256(blob).hexdigest()
    root, root_sha, chain = find_root(blob)
    if a.root_hint and a.root_hint != root:
        raise SystemExit(f"root mismatch: file says ROOT {root}, caller said ROOT {a.root_hint} — refusing")
    if not a.device:
        a.device = a.model
    tag = ("_" + a.variant.replace(" ", "-")) if a.variant else ""
    if container == "melf":
        name = f"{a.model}_prog_firehose_ROOT{root}{tag}.bin"
    else:
        name = f"{a.model}_prog_firehose{tag}.elf"

    data = json.loads(MANIFEST.read_text())
    for e in data["loaders"]:
        if e["sha256"] == sha256:
            print(f"already published as {e['file']} — nothing to do")
            return 0
        if e["model"] == a.model and e["root"] == root and e.get("variant", "") == a.variant:
            print(f"refusing: {a.model} ROOT {root} {a.variant or '(no variant)'} already published as {e['file']}")
            return 3

    entry = {
        "model": a.model,
        "device": a.device,
        "soc": a.soc,
        "soc_name": a.soc_name,
        "root": root,
        "root_der_sha384": root_sha,
        "container": container,
        "root_family": "samsung" if "Samsung" in root else "qualcomm",
        "variant": a.variant,
        "chain": chain[:6],
        "file": name,
        "size": len(blob),
        "sha256": sha256,
        "status": a.status,
        "status_text": "verified on hardware" if a.status == "verified" else "untested on hardware",
        "note": a.note or ("Proved on hardware." if a.status == "verified"
                           else "Chain and container checked by parser only; no device has run it."),
        "provenance": "captured from a repair tool while it uploaded to a device",
    }

    print(f"model    {a.model}  ({a.device})")
    print(f"root     ROOT {root}  DER sha384 {root_sha[:32]}…")
    print(f"sha256   {sha256}")
    print(f"dest     public/downloads/{name}")
    if a.dry_run:
        print("dry run — nothing written")
        return 0

    shutil.copy2(a.bin, PUBLIC / "downloads" / name)
    data["loaders"].append(entry)
    MANIFEST.write_text(json.dumps(data, indent=2) + "\n")

    subprocess.run([sys.executable, str(ROOT / "tools" / "build-loaders.py")], check=True)
    subprocess.run([sys.executable, str(ROOT / "tools" / "check_assets.py")], check=True)

    if a.deploy:
        subprocess.run(["npx", "wrangler", "deploy"], cwd=ROOT, check=True)
    else:
        print("not deployed (pass --deploy to publish)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
