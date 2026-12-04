# Release Signing & Owner-Gated Release Steps (site-deploy)

Status: scaffold/template. **No real keys, certs, or secrets are committed.** All signing/publishing steps below are owner-gated.

## Scope

Covers site-deploy release artifacts:
- `public/assets/versions.json` update manifest (schema 3)
- download artifacts referenced by manifest (`public/downloads/*` or KV-pinned artifacts)
- pack catalogue integrity (`public/packs/catalogue.json`, `tools/check_pack_integrity.py`)
- checksums/SBOM/release gate scaffolding

## Owner-gated prerequisites

- [ ] **Signing keys**: generate/update signing keys offline or in approved KMS/HSM. Never commit private keys/certs.
- [ ] **Trusted key distribution**: publish public keys to desktop updaters/apps through pinned config; document key id, algorithm, rotation, revocation.
- [ ] **CI secrets**: provision environment-protected secrets in GitHub. No secrets in repo.
- [ ] **Publish authority**: define who can approve manifest/artifact publication and rollback.

## Manifest signing (versions.json)

`tools/build_versions.py` already carries optional signature fields from `tools/versions.meta.json`:
- per artifact: `signature`/`sigKeyId` -> `debSignature`/`debSigKeyId`, etc.
- manifest-level: `manifestSignature`, `manifestSigKeyId` (or aliases)

Build does **not** sign; it only carries fields. Owner-gated CI step must:
1. Build manifest from vetted meta/artifacts.
2. Generate canonical payload (owner-defined, documented).
3. Sign with approved key (`TODO: key id/alg`).
4. Write signature fields into manifest/meta.
5. Verify with trusted public key before publish.
6. Fail closed if signature present but invalid/untrusted.

## Local/CI checks (no secrets required)

```bash
python3 -m py_compile tools/release_gate.py tools/build_versions.py tools/check-version-drift.py tools/check_pack_integrity.py
python3 tools/check-version-drift.py
python3 tools/build_versions.py --check
python3 tools/release_gate.py --catalogue --version-drift --manifest public/assets/versions.json
# TODO(owner): add --sha256sums and --sbom paths for real release artifacts
```

## CI template

`.github/workflows/release-gate.yml` is a **template** with TODOs. It includes release gate, SBOM generation/upload, checksum generation/upload, and a disabled signing placeholder job.

Enable signing only after:
- secrets/certs provisioned
- canonical signing payload documented
- trusted key verification wired in updaters
- publish workflow requires successful verification

## Verification policy

- SHA-256 and size checks remain mandatory.
- Signature metadata present but incomplete/invalid/untrusted = fail closed.
- Never report "signed" unless verified against trusted key.
- No fake keys/certs/signatures in repo or CI.

## Related

- `tools/build_versions.py`
- `tools/release_gate.py`
- `tools/check-version-drift.py`
- `tools/check_pack_integrity.py`
- `../unbolt-dev/spec/UPDATER-MANIFEST.md`
- `../unbolt-dev/docs/UPDATE-MANIFEST-VERIFICATION.md`
