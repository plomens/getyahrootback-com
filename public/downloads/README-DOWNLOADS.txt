Unbolt Vol.5 downloads — staged for review, 2026-11-09.

The Vol.5 artifacts are copied into this folder so the draft downloads page is
fully clickable during review (APKs, .debs and Windows .exe files). They are
byte-identical to the release folders in `~/Desktop/Unbolt Vol.5/`; the hashes in
`SHA256SUMS.txt` and `assets/versions.json` match them.

At publish time:
  - the four Windows .exe files exceed the 25 MiB Workers static-asset limit and
    must be uploaded to the R2 bucket (or the page links switched to R2 URLs);
  - everything else can ship as static assets from `public/downloads/`.
