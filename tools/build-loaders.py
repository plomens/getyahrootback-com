#!/usr/bin/env python3
"""Render the EDL loader table and the downloads cards from tools/loaders.json.

One source of truth, so the page, the cards and SHA256SUMS can never disagree.

    python3 tools/build-loaders.py            # rewrite both pages
    python3 tools/build-loaders.py --check    # exit 1 if a page is stale
"""
from __future__ import annotations

import json
import pathlib
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import loader_tables  # noqa: E402

ROOT = pathlib.Path(__file__).resolve().parent.parent
PUBLIC = ROOT / "public"
MANIFEST = ROOT / "tools" / "loaders.json"
EDL_PAGE = PUBLIC / "edl" / "index.html"
DL_PAGE = PUBLIC / "downloads" / "index.html"
SUMS = PUBLIC / "downloads" / "SHA256SUMS.txt"

EDL_START = "<!-- LOADERS:START -->"
EDL_END = "<!-- LOADERS:END -->"
DL_START = "<!-- EDL-CARDS:START -->"
DL_END = "<!-- EDL-CARDS:END -->"


def human_size(n: int) -> str:
    return f"{n / 1048576:.2f} MB"


def short_hash(h: str) -> str:
    return f"{h[:8]}…{h[-8:]}"


def container_label(e: dict) -> str:
    return "MELF, 5 ELFs" if e.get("container", "melf") == "melf" else "ELF + embedded hash segment"


def root_label(e: dict) -> str:
    fam = e.get("root_family") or ("samsung" if "Samsung" in e.get("root", "") else "qualcomm")
    return f"ROOT {e['root']}" if fam == "qualcomm" else "Samsung attestation"


def row_html(e: dict, root_head: str = 'root') -> str:
    return f"""              <tr>
                <td data-label="model"><span class="m-brand">{e['model']}</span><br><span class="m-note">{e['device']}{(' · ' + e['variant']) if e.get('variant') else ''}{(' · also ' + ', '.join(e['also'])) if e.get('also') else ''}</span></td>
                <td data-label="soc">{e['soc']}<br><span class="m-note">{e['soc_name']}</span></td>
                <td data-label="{root_head}"><code>{root_label(e)}</code><br><span class="m-note">{short_hash(e['root_der_sha384'])}</span></td>
                <td data-label="size">{human_size(e['size'])}<br><span class="m-note">{e['size']:,} B</span></td>
                <td data-label="sha-256">
                  <details class="fhash">
                    <summary><code>{short_hash(e['sha256'])}</code></summary>
                    <code>{e['sha256']}</code>
                  </details>
                </td>
                <td data-label="status"><span class="method-chip {'green' if e['status'] == 'verified' else 'amber'}">{e['status']}</span></td>
                <td data-label="file"><a href="/downloads/{e['file']}" download>Download</a><br><span class="m-note">{e['file']}</span><br><span class="m-note"><span data-dl="{e['file']}">—</span> downloads</span></td>
              </tr>"""


GROUPS = [
    ("qualcomm", "qualcomm root · ECDSA384",
     "Five ELFs in one container, signed under an <code>ECDSA384 ROOT</code> certificate that the SoC itself fuses. "
     "The root below is the number to match against the phone; the SHA-384 of that root certificate is on every card, "
     "so you can compare it with the fuse rather than trusting the label.",
     "root"),
    ("samsung", "samsung attestation",
     "One ELF with its hash segment appended, which is what the older Snapdragon Samsung boards take. "
     "There is no Qualcomm root number for these at all — the certificate chain ends at Samsung's attestation root, "
     "so the thing to verify is the chain and the SHA-256, not a <code>ROOT n</code>.",
     "chain"),
]


def table_rows(loaders: list[dict]) -> str:
    out = []
    for key, title, blurb, root_head in GROUPS:
        rows = [row_html(e, root_head) for e in loaders if (e.get("root_family") or ("samsung" if "Samsung" in e.get("root", "") else "qualcomm")) == key]
        if not rows:
            continue
        n = len(rows)
        out.append(f"""        <div class="dl-group" id="{key}">{title} · {n} loader{'' if n == 1 else 's'}</div>
        <p class="dl-group-note">{blurb}</p>
        <div class="m-table-wrap">
          <table class="m-table" aria-label="Samsung EDL loaders, {key}">
            <thead>
              <tr>
                <th scope="col">model</th>
                <th scope="col">SoC</th>
                <th scope="col">{root_head}</th>
                <th scope="col">size</th>
                <th scope="col">SHA-256</th>
                <th scope="col">status</th>
                <th scope="col">file</th>
              </tr>
            </thead>
            <tbody>
{chr(10).join(rows)}
            </tbody>
          </table>
        </div>""")
    return "\n".join(out)


def card(e: dict) -> str:
    return f"""        <div class="dl-card">
            <div class="dl-card-head">
              <h3 class="dl-name">{e['model']} firehose programmer{(' · ' + e['variant']) if e.get('variant') else ''}</h3>
            </div>
            <p class="dl-kind">Qualcomm EDL programmer ({container_label(e)})</p>
            <p class="dl-lead">Signed under <code>{e['root_label'] if 'root_label' in e else ("ECDSA384 ROOT " + e['root'] if e.get('container','melf')=='melf' else e['root'])}</code> (<code>{e['root_der_sha384'][:16]}…</code>), the root an {e['model']} fuses. {e['note']}</p>
            <ul class="dl-chips"><li>{root_label(e)}</li><li>{human_size(e['size'])}</li><li>{container_label(e)}</li><li>{e['status_text']}</li><li><span data-dl="{e['file']}">—</span> downloads</li></ul>
            <div class="dl-cta"><a class="btn dl-os" href="/downloads/{e['file']}" download><span>Download</span><b>{human_size(e['size'])}</b></a><a class="dl-more" href="/edl/#loaders">Why the key matters →</a></div>
            <details class="dl-verify"><summary>How this file was verified</summary><p class="muted small">The signing root was parsed out of the certificate chain inside the file, not taken from its name. Compare it against the fuse read from the phone with <code>edl.py printgpt</code> or any X.509 parser.</p><dl class="dl-meta dl-hashes"><div><dt>root certificate</dt><dd><code>{root_label(e)}</code><span class="dl-vsize">CN</span></dd></div><div><dt>SHA-384 of the root DER</dt><dd><code>{e['root_der_sha384']}</code><span class="dl-vsize">{len(e['root_der_sha384'])} hex</span></dd></div><div><dt>container</dt><dd><code>{container_label(e)}</code><span class="dl-vsize">{e['size']:,} B</span></dd></div></dl><p class="muted small">Provenance: {e['provenance']}. Nothing here is uploaded; the check is local.</p></details>
            <details class="dl-verify"><summary>Verify this download</summary><p class="muted small">Compare with the file you got. Nothing is uploaded.</p><dl class="dl-meta dl-hashes"><div><dt>{e['file']}</dt><dd><code>{e['sha256']}</code><span class="dl-vsize">{human_size(e['size'])}</span></dd></div></dl><p class="muted small">Linux <code>sha256sum file</code> · Windows <code>certutil -hashfile file SHA256</code> · macOS <code>shasum -a 256 file</code>. All hashes: <a href="/downloads/SHA256SUMS.txt">SHA256SUMS.txt</a>.</p></details>
            <p class="dl-fineprint">Samsung-signed binary, {e['provenance']}. {e['size']:,} bytes. Not affiliated with Samsung or Qualcomm. {e['status_text'].capitalize()}. Verify the root certificate before trusting any copy.</p>
        </div>"""


def replace_between(text: str, start: str, end: str, body: str) -> str:
    i = text.find(start)
    j = text.find(end)
    if i < 0 or j < 0 or j < i:
        raise SystemExit(f"markers not found: {start} … {end}")
    return text[: i + len(start)] + "\n" + body + "\n" + text[j:]


def apply_counts(loaders: list[dict]) -> None:
    """Fill <!--COUNT:name-->N<!--/COUNT--> markers in the home and downloads banners."""
    import re as _re
    models = set()
    for e in loaders:
        models.add(e["model"])
        for m in e.get("also", []):
            models.add(m)
    fam = lambda e: e.get("root_family") or ("samsung" if "Samsung" in e.get("root", "") else "qualcomm")
    values = {
        "loaders": len(loaders),
        "models": len(models),
        "qualcomm": sum(1 for e in loaders if fam(e) == "qualcomm"),
        "samsung": sum(1 for e in loaders if fam(e) == "samsung"),
    }
    for page in (PUBLIC / "index.html", DL_PAGE):
        src = page.read_text()
        out = src
        for name, val in values.items():
            out = _re.sub(r"(<!--COUNT:%s-->)[^<]*(<!--/COUNT-->)" % name,
                          lambda m, v=val: m.group(1) + str(v) + m.group(2), out)
        if out != src:
            page.write_text(out)
            print(f"counts applied to {page.name}")


def patterns_block(loaders: list[dict]) -> str:
    """A measured-patterns table: one row per SoC, showing which models and how many keys."""
    by_soc: dict[str, dict] = {}
    for e in loaders:
        d = by_soc.setdefault(e["soc"], {"models": set(), "roots": set(), "files": 0})
        d["models"].add(e["model"])
        for m in e.get("also", []):
            d["models"].add(m)
        d["roots"].add(root_label(e) if root_label(e).startswith("ROOT") else "Samsung attestation")
        d["files"] += 1
    rows = []
    for soc in sorted(by_soc):
        d = by_soc[soc]
        models = ", ".join(sorted(d["models"]))
        roots = ", ".join(sorted(d["roots"]))
        rows.append(f"""              <tr>
                <td data-label="soc"><code>{soc}</code></td>
                <td data-label="models">{models}</td>
                <td data-label="files">{d['files']}</td>
                <td data-label="keys">{len(d['roots'])} — {roots}</td>
              </tr>""")
    return f"""        <div class="m-table-wrap">
          <table class="m-table" aria-label="Keys measured per SoC">
            <thead>
              <tr>
                <th scope="col">SoC</th>
                <th scope="col">models in the library</th>
                <th scope="col">files</th>
                <th scope="col">distinct keys</th>
              </tr>
            </thead>
            <tbody>
{chr(10).join(rows)}
            </tbody>
          </table>
        </div>"""


def main() -> int:
    check = "--check" in sys.argv
    data = json.loads(MANIFEST.read_text())
    loaders = sorted(data["loaders"], key=lambda e: (e["model"], e["root"]))

    edl = EDL_PAGE.read_text()
    new_edl = replace_between(edl, EDL_START, EDL_END, table_rows(loaders))
    dl = DL_PAGE.read_text()
    new_dl = replace_between(dl, DL_START, DL_END,
                             loader_tables.downloads_table(loaders, root_label,
                                                           human_size, short_hash, container_label))

    stale = []
    if new_edl != edl:
        stale.append(EDL_PAGE.name)
    if new_dl != dl:
        stale.append(DL_PAGE.name)

    if check:
        if stale:
            print(f"stale: {', '.join(str(s) for s in stale)}")
            return 1
        print("pages up to date")
        return 0

    # apply the generated patterns table to the page we just built, never to a
    # fresh read of the old file (that would republish the previous run's rows)
    if "<!--PATTERNS:START-->" in new_edl:
        new_edl = replace_between(new_edl, "<!--PATTERNS:START-->", "<!--PATTERNS:END-->", patterns_block(loaders))
    EDL_PAGE.write_text(new_edl)
    DL_PAGE.write_text(new_dl)
    apply_counts(loaders)

    # keep SHA256SUMS in sync: every loader file must have exactly one line
    existing = [ln for ln in SUMS.read_text().splitlines() if ln.strip()]
    have = {ln.split()[-1]: ln for ln in existing if not ln.startswith("#")}
    changed = False
    for e in loaders:
        line = f"{e['sha256']}  {e['file']}"
        if have.get(e["file"]) != line:
            have[e["file"]] = line
            changed = True
    if changed:
        head = [ln for ln in existing if ln.startswith("#")]
        body = sorted(l for l in have.values() if not l.startswith("#"))
        SUMS.write_text("\n".join(head + body) + "\n")

    print(f"rendered {len(loaders)} loader(s) into {EDL_PAGE.name} and {DL_PAGE.name}"
          + (", SHA256SUMS updated" if changed else ""))
    for e in loaders:
        print(f"  {e['model']:<10} ROOT {e['root']:<4} {e['file']}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
