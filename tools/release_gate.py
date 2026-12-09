#!/usr/bin/env python3
"""Local/CI release gate (fail-closed).

Runs pack/catalogue/version/SHA/SBOM checks. No real signing is performed.

Checks:
  - pack-selftest: tools/ubpack_selftest.py
  - store-gate: tools/store_gate.py on given pack(s)
  - pack-catalogue: site pack catalogue/hash/signature integrity if present
  - version-drift: site-deploy/tools/check-version-drift.py if present
  - sha256sums: verify SHA256SUMS files in given dirs/files
  - sbom: verify SBOM JSON files exist and have required fields
  - manifest: validate update manifest schema/signature field shape

Usage:
  python3 tools/release_gate.py --all
  python3 tools/release_gate.py --selftest --sha256sums /path/to/SHA256SUMS
  python3 tools/release_gate.py --catalogue /path/to/site-deploy
  python3 tools/release_gate.py --sbom /path/to/sbom.json
  python3 tools/release_gate.py --manifest /path/to/versions.json

Exit 0 only if all selected checks pass.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def run(cmd: list[str], cwd: Path | None = None) -> tuple[int, str]:
    p = subprocess.run(cmd, cwd=str(cwd) if cwd else None, capture_output=True, text=True)
    out = (p.stdout or "") + (p.stderr or "")
    return p.returncode, out.strip()


def _dev_tools() -> Path:
    """Where the pack tooling lives. `UNBOLT_DEV` wins; the suite checkout is the default."""
    return Path(os.environ.get("UNBOLT_DEV", str(Path.home() / "unbolt-dev")))


def check_selftest() -> tuple[bool, str]:
    """Build → sign → verify → tamper-reject, with the tooling the app actually ships.

    A missing tool is a FAIL, not a skip: a release gate that cannot check the pack
    format is not a gate (2026-12-07 — it reported PASS while checking nothing).
    """
    script = _dev_tools() / "tools" / "ubpack.py"
    if not script.exists():
        return False, f"FAIL: no pack tooling at {script} (set UNBOLT_DEV)"
    code, out = run([sys.executable, str(script), "selftest"], cwd=script.parent)
    tail = out.splitlines()[-1] if out else ("ok" if code == 0 else "failed")
    return code == 0, tail


def check_store_gate(pack: Path, keys: Path | None = None) -> tuple[bool, str]:
    cmd = [sys.executable, str(ROOT / "tools" / "store_gate.py"), str(pack)]
    if keys:
        cmd += ["--keys", str(keys)]
    code, out = run(cmd, cwd=ROOT)
    tail = out.splitlines()[-1] if out else ""
    return code == 0, tail or ("PASS" if code == 0 else "FAIL")


def check_catalogue(site_root: Path) -> tuple[bool, str]:
    """The published catalogue must be the signed envelope, not the plain list.

    An unsigned catalogue lets a mirror drop or reorder entries while every row still
    looks valid (audit gap 2). Verified against Unpaq's trust store.
    """
    catalogue = site_root / "public" / "packs" / "catalogue.json"
    if not catalogue.exists():
        catalogue = site_root / "packs" / "catalogue.json"
    if not catalogue.exists():
        return False, "FAIL: no published catalogue to verify"
    # The signer runs with its own cwd, so a relative site root ('--catalogue .')
    # used to hand it 'public/packs/catalogue.json' from the wrong directory and
    # crash with FileNotFoundError (Q1587).
    catalogue = catalogue.resolve()
    signer = _dev_tools() / "tools" / "sign_catalogue.py"
    if not signer.exists():
        return False, f"FAIL: no catalogue verifier at {signer} (set UNBOLT_DEV)"
    code, out = run([sys.executable, str(signer), "verify", str(catalogue)], cwd=signer.parent)
    tail = out.splitlines()[-1] if out else ""
    return code == 0, tail or ("PASS" if code == 0 else "FAIL")


def check_version_drift(site_root: Path) -> tuple[bool, str]:
    script = site_root / "tools" / "check-version-drift.py"
    if not script.exists():
        return False, f"missing {script}"
    code, out = run([sys.executable, str(script)], cwd=site_root)
    tail = out.splitlines()[-1] if out else ""
    return code == 0, tail or ("PASS" if code == 0 else "FAIL")


def _sha256(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def check_sha256sums(target: Path) -> tuple[bool, str]:
    files: list[Path] = []
    if target.is_file():
        files = [target]
    elif target.is_dir():
        files = sorted([p for p in target.rglob("SHA256SUMS*") if p.is_file()])
    else:
        return False, f"missing {target}"
    if not files:
        return False, f"no SHA256SUMS files found under {target}"
    failures = []
    checked = 0
    for sf in files:
        base = sf.parent
        for line in sf.read_text(encoding="utf-8", errors="replace").splitlines():
            line = line.strip()
            if not line or line.startswith("#"):
                continue
            # format: <hash>  <file> or <hash> *<file>
            parts = line.split(None, 1)
            if len(parts) != 2:
                failures.append(f"{sf}: malformed line: {line[:80]}")
                continue
            want, name = parts[0].strip().lower(), parts[1].strip().lstrip("*")
            fp = (base / name).resolve()
            if not fp.exists():
                failures.append(f"{sf}: missing {name}")
                continue
            got = _sha256(fp)
            checked += 1
            if got != want:
                failures.append(f"{sf}: {name} sha256 mismatch")
    if failures:
        return False, "; ".join(failures[:8]) + (f" (+{len(failures)-8} more)" if len(failures) > 8 else "")
    return True, f"{checked} hash(es) verified across {len(files)} file(s)"


def check_sbom(path: Path) -> tuple[bool, str]:
    if not path.exists():
        return False, f"missing {path}"
    files = [path] if path.is_file() else sorted(path.rglob("*.sbom.json")) + sorted(path.rglob("*sbom*.json"))
    files = [f for f in files if f.is_file()]
    if not files:
        return False, f"no SBOM JSON files found under {path}"
    bad = []
    for f in files:
        try:
            data = json.loads(f.read_text(encoding="utf-8"))
        except Exception as exc:
            bad.append(f"{f.name}: invalid JSON ({exc})")
            continue
        # Accept CycloneDX or simple inventory format
        if isinstance(data, dict) and data.get("bomFormat") == "CycloneDX":
            if not data.get("specVersion") or not isinstance(data.get("components"), list):
                bad.append(f"{f.name}: CycloneDX missing specVersion/components")
        elif isinstance(data, dict) and data.get("schema") == "unbolt-sbom/1":
            if not isinstance(data.get("components"), list):
                bad.append(f"{f.name}: unbolt-sbom/1 missing components")
        else:
            bad.append(f"{f.name}: unrecognized SBOM schema (expected CycloneDX or unbolt-sbom/1)")
    if bad:
        return False, "; ".join(bad[:8])
    return True, f"{len(files)} SBOM file(s) valid"


def check_suite_contract() -> tuple[bool, str]:
    script = ROOT / "tools" / "gen_suite_link.py"
    if not script.exists():
        return True, "SKIP (no gen_suite_link.py in this repo)"
    code, out = run([sys.executable, str(script), "--check"], cwd=ROOT)
    tail = out.splitlines()[-1] if out else ("ok" if code == 0 else "failed")
    return code == 0, tail


def _sig_pair(container: dict, sig_keys: tuple[str, ...], kid_keys: tuple[str, ...]) -> tuple[str | None, str | None]:
    sig = next((container.get(k) for k in sig_keys if isinstance(container.get(k), str) and container.get(k).strip()), None)
    kid = next((container.get(k) for k in kid_keys if isinstance(container.get(k), str) and container.get(k).strip()), None)
    return sig, kid


def check_manifest(path: Path) -> tuple[bool, str]:
    """Validate update manifest shape and optional signature fields.

    Fails closed on malformed signature metadata. Presence of signatures without
    trusted key verification is reported as owner-gated (not faked as verified).
    """
    if not path.exists():
        return False, f"missing {path}"
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except Exception as exc:
        return False, f"invalid JSON: {exc}"
    if not isinstance(data, dict):
        return False, "manifest must be a JSON object"

    bad: list[str] = []
    signed = 0
    # Manifest-level signature
    sig, kid = _sig_pair(data, ("manifestSignature", "signature"), ("manifestSigKeyId", "sigKeyId", "sig_key_id"))
    if bool(sig) ^ bool(kid):
        bad.append("manifest signature metadata incomplete (need signature + sig_key_id)")
    elif sig and kid:
        signed += 1

    tools = data.get("tools")
    if tools is not None and not isinstance(tools, dict):
        bad.append("tools must be an object when present")
        tools = {}
    for name, entry in (tools or {}).items():
        if not isinstance(entry, dict):
            bad.append(f"{name}: tool entry must be an object")
            continue
        for prefix in ("deb", "exe", "apk"):
            sig, kid = _sig_pair(
                entry,
                (f"{prefix}Signature", f"{prefix}_signature"),
                (f"{prefix}SigKeyId", f"{prefix}_sig_key_id", f"{prefix}SigKeyId"),
            )
            if bool(sig) ^ bool(kid):
                bad.append(f"{name}.{prefix}: signature metadata incomplete")
            elif sig and kid:
                signed += 1
            for alg_key in (f"{prefix}SignatureAlg", f"{prefix}_signature_alg"):
                v = entry.get(alg_key)
                if v is not None and not isinstance(v, str):
                    bad.append(f"{name}.{prefix}: {alg_key} must be string")

    for k in ("manifestSignatureAlg", "signatureAlg", "signature_alg"):
        v = data.get(k)
        if v is not None and not isinstance(v, str):
            bad.append(f"{k} must be string")

    if bad:
        return False, "; ".join(bad[:8]) + (f" (+{len(bad)-8} more)" if len(bad) > 8 else "")

    msg = f"schema={data.get('schema')} tools={len(tools or {})}"
    if signed:
        msg += f"; {signed} signature field(s) present (verification owner-gated, fail-closed at runtime without trusted keys)"
    else:
        msg += "; no signature fields present (SHA-256/size flow only)"
    return True, msg


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--all", action="store_true", help="Run all checks with defaults")
    ap.add_argument("--selftest", action="store_true")
    ap.add_argument("--store-gate", nargs="+", metavar="PACK", help="Run store_gate.py on pack(s)")
    ap.add_argument("--catalogue", metavar="SITE_ROOT", help="Run site pack integrity check")
    ap.add_argument("--version-drift", metavar="SITE_ROOT", help="Run site version drift check")
    ap.add_argument("--sha256sums", nargs="+", metavar="PATH", help="Verify SHA256SUMS files/dirs")
    ap.add_argument("--sbom", nargs="+", metavar="PATH", help="Verify SBOM JSON files/dirs")
    ap.add_argument("--manifest", nargs="+", metavar="PATH", help="Validate update manifest(s) and signature field shape")
    ap.add_argument("--contract", action="store_true", help="Verify generated SuiteContract files match spec/suite-link.json")
    ap.add_argument("--keys", default=None, help="Keys file for store-gate")
    ap.add_argument("--staging", action="store_true", help="Also verify ~/Desktop/Unbolt One/SHA256SUMS.txt (whole staging tree)")
    args = ap.parse_args()

    selected = any([args.all, args.selftest, args.store_gate, args.catalogue, args.version_drift, args.sha256sums, args.sbom, args.manifest, args.contract])
    if not selected:
        ap.print_help()
        return 2

    results: list[tuple[str, bool, str]] = []
    if args.all or args.selftest:
        ok, msg = check_selftest()
        results.append(("pack-selftest", ok, msg))
    if args.all or args.contract:
        ok, msg = check_suite_contract()
        results.append(("suite-contract", ok, msg))
    for pack in (args.store_gate or []):
        ok, msg = check_store_gate(Path(pack), Path(args.keys) if args.keys else None)
        results.append((f"store-gate:{Path(pack).name}", ok, msg))
    if args.catalogue:
        ok, msg = check_catalogue(Path(args.catalogue))
        results.append(("catalogue", ok, msg))
    elif args.all:
        # default site-deploy location
        sr = Path.home() / "site-deploy"
        if sr.exists():
            ok, msg = check_catalogue(sr)
            results.append(("catalogue", ok, msg))
    if args.version_drift:
        ok, msg = check_version_drift(Path(args.version_drift))
        results.append(("version-drift", ok, msg))
    elif args.all:
        sr = Path.home() / "site-deploy"
        if sr.exists():
            ok, msg = check_version_drift(sr)
            results.append(("version-drift", ok, msg))
    for t in (args.sha256sums or []):
        ok, msg = check_sha256sums(Path(t))
        results.append((f"sha256sums:{Path(t).name}", ok, msg))
    # Whole-tree staging manifests are noisy (they include backups and change on
    # every edit). Only check the repo's own manifest by default; the staging
    # tree can be checked explicitly with --sha256sums or --staging.
    staging_arg = getattr(args, "staging", False)
    dirs = [ROOT]
    if staging_arg:
        dirs.append(Path.home() / "Desktop" / "Unbolt One")
    for d in dirs:
        s = d / "SHA256SUMS.txt"
        if s.exists():
            ok, msg = check_sha256sums(s)
            results.append((f"sha256sums:{d.name}", ok, msg))
    for t in (args.sbom or []):
        ok, msg = check_sbom(Path(t))
        results.append((f"sbom:{Path(t).name}", ok, msg))
    for t in (args.manifest or []):
        ok, msg = check_manifest(Path(t))
        results.append((f"manifest:{Path(t).name}", ok, msg))
    if args.all:
        for candidate in [Path.home() / "site-deploy" / "public" / "assets" / "versions.json", ROOT / "spec" / "examples" / "update-manifest" / "versions.unsigned.example.json"]:
            if candidate.exists():
                ok, msg = check_manifest(candidate)
                results.append((f"manifest:{candidate.name}", ok, msg))

    failed = [r for r in results if not r[1]]
    for name, ok, msg in results:
        print(f"{'PASS' if ok else 'FAIL'} {name}: {msg}")
    print(f"RELEASE GATE: {'PASS' if not failed else f'FAIL ({len(failed)}/{len(results)})'}")
    return 0 if not failed else 1


if __name__ == "__main__":
    raise SystemExit(main())
