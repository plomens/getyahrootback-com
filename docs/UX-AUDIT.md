# UX audit — getyahrootback.com draft (2026-12-05)

Scope: 473 HTML pages, shared dock/topbar/footer/crumb/page-next shell, 41 top-level sections.
Method: page-type inventory, navigation (dock) link inventory, template consistency checks, responsive + a11y gates.

## 1. Inventory

| Page type | Count | Notes |
|---|---|---|
| Device wiki | 314 | `devices/<slug>/` — structured (specs, unlock, root, payloads) |
| iOS lab | 77 | `ios/...` |
| Research | 22 | `research/*` (library, evidence, breakthroughs, CVEs, playground) |
| CVEs | 7 | `cves/*` |
| Methods | 5 | root methods, payloads, tips, firmware, ADB |
| EDL loaders | 4 | `edl/` |
| Tools index | 4 | `tools/` |
| Core (home, about, downloads, …) | ~39 | singletons |

Shared shell on 473/473 pages: topbar, dock, breadcrumb, footer, page-next, visit-counter (home only).

## 2. Navigation (dock)

Current groups (after the 2026-12-05 dedup pass) — 44 unique links, all preserved:

- Start: Home, Devices (wiki / plug-in / compare / verified / submit)
- Root & firmware: Guides (methods, payloads, tips, firmware, ADB, troubleshoot, glossary, iOS)
- Downloads: Android apps, desktop programs, tool pages, EDL, all downloads, checksums
- Projects: Fold 6, Rabbit R1, R1 journey, NetHunter, Stemcell, design packs, journeys, unlock status
- Crucible (standalone)
- Research: library, evidence, breakthroughs, CVEs, playground
- Community: community, search
- About (deduped): about, credits, corrections, security, privacy, terms, start here, donate

Findings:
- "Projects" mixes device-specific pages (Fold 6, R1) with tooling (packs, stemcell, journeys). Split into "Devices we work on" and "Projects & journeys".
- "More/About" is still a junk drawer for miscellaneous; acceptable but should be renamed "About & legal".
- No "home" breadcrumb on the homepage itself; fine.
- Mobile: dock collapses to a bottom bar; topbar search shrinks to 120px — acceptable.

## 3. Template consistency

- Breadcrumb: 471/473 (2 missing — 404, offline: intentional).
- H1: 473/473.
- Lead paragraph immediately after H1: 178/473. The 295 without are almost all device pages, which open with a spec table — acceptable, but a one-line summary lead would help scanning.
- Footer: 473/473 (after the 2026-12-05 fix).
- page-next: 466/473.

## 4. Findings (priority)

P0 — done this pass
- Top bar: logo hidden on desktop (side rail carries brand), search input real, ⌘K button removed, pallet circle + streak box pushed right.
- Hero community visits counter restored.
- Download counters verified rendering (17,042 total, 148 files).
- a11y: 0 axe violations (dark + light).
- Voice check clean, content gate clean, drift gate clean.

P1 — recommended next
- Add a one-line lead to device pages (314 pages) summarising the device + unlock status, so the H1 is not immediately followed by a table.
- Split "Projects" into "Devices we work on" (Fold 6, R1, NetHunter, Stemcell, unlock status) and "Projects & journeys" (packs, journeys, R1 journey).
- Rename "More" → "About & legal" for clarity.
- Homepage: add a "What's new / latest release" strip below the hero (currently only the start-here grid).
- `/search/`: ensure the search input on the top bar focuses the page search on Enter (already routes to /search/?q=).

P2 — later
- Mobile: test the bottom dock at 360px and 414px with the new topbar search width.
- Add `aria-current="page"` to the active dock item (site.js already toggles a class; verify SR announcement).
- Performance: Lighthouse pass on /, /devices/, /downloads/.

## 5. Constraints respected
- No link lost in the 2026-12-05 dedup (44 unique dock links preserved).
- No content lost (check-content gate green, 473 pages).
- All changes verified by gates, not by inspection.
