#!/usr/bin/env python3
"""Build the Design Packs journey pages from the site's own shell.

Copies the head/nav/footer straight out of an existing page so the new pages cannot drift from
the live chrome, then splices in their own content. Nothing is deployed by this script.
"""
from __future__ import annotations

import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PUBLIC = ROOT / "public"
SHELL = (PUBLIC / "programs" / "index.html").read_text(encoding="utf-8")

HEAD, TAIL = SHELL.split('<main class="page" id="main-content">', 1)
FOOT = "</main>" + TAIL.split("</main>", 1)[1]


def page(title: str, description: str, canonical: str, body: str) -> str:
    head = HEAD
    head = re.sub(r"<title>.*?</title>", f"<title>{title}</title>", head, count=1, flags=re.S)
    head = re.sub(r'<meta name="description" content="[^"]*">',
                  f'<meta name="description" content="{description}">', head, count=1)
    head = re.sub(r'<link rel="canonical" href="[^"]*">',
                  f'<link rel="canonical" href="https://www.getyahrootback.com{canonical}">', head, count=1)
    head = head.replace("data-section=\"programs\"", "data-section=\"journeys\"")
    return (
        head
        + '<main class="page" id="main-content">\n'
        + body
        + FOOT
    )


DETAIL = """
<nav class="crumb" aria-label="Breadcrumb"><a href="/">home</a><span>/</span><a href="/journeys/">journeys</a><span>/</span><span>Design Packs</span></nav>

<h1>Design Packs</h1>
<p class="muted">A studio for the Unbolt suite — build your own clock, icons and cards, then install them into PolyQon. In development; arriving in the next few weeks.</p>

<link rel="stylesheet" href="/assets/design-packs.css?v=20261129">
<section class="dp-trailer" aria-label="Design Packs preview">
  <div>
    <span class="dp-tag">In development · next few weeks</span>
    <h2>Your phone. Designed by you.</h2>
    <p>One studio, one pack file, one switch. Shape an object against a live preview, export it, and watch the app restyle through its own theme engine.</p>
  </div>
  <div class="dp-shots">
    <figure><img src="/assets/shots/design-packs/studio.webp?v=20261129" alt="The Unbolt Dev studio with the status-bar clock workspace and its live preview" decoding="async" width="968" height="2376"><figcaption>the studio</figcaption></figure>
    <figure><img src="/assets/shots/design-packs/applied.webp?v=20261129" alt="PolyQon restyled by an installed design pack" decoding="async" width="968" height="2376"><figcaption>applied</figcaption></figure>
  </div>
</section>

<article class="content">
  <h2 class="sec-title">the studio</h2>
  <p class="lead">
    Unbolt Dev is the workshop. You pick an object — the status-bar clock, your app icons, the
    cards on the home screen — and shape it against a live preview that uses the real values, not a
    mock-up. Export when it feels right.
  </p>
  <div class="cards">
    <article class="dl-card">
      <div class="dl-card-head"><h3 class="dl-name">Workspaces</h3><span class="dl-tag">one per object</span></div>
      <ul class="dl-chips"><li>clock</li><li>app icons</li><li>card layout</li><li>more each week</li></ul>
      <ul class="features">
        <li><strong>Controls are generated, not hand-built.</strong> Every slider, chip and colour row comes from the same object registry the apps render from — so a control cannot exist that the app cannot honour.</li>
        <li><strong>Bounds are real.</strong> Corner radius 0–48 dp, padding 0–32, font 8–96, gradient stops 2–6 with positions that cannot go backwards. The slider cannot leave the range because the spec says so.</li>
        <li><strong>Live preview</strong> of the clock face with its gradient, the icon with its mask and glyph scale, the card with its slots in the order you set.</li>
        <li><strong>Undo, reset, import, export.</strong> Import re-validates before anything loads; export validates before the file is written.</li>
      </ul>
    </article>
  </div>

  <h2 class="sec-title">the pack</h2>
  <p class="lead">
    A <code>.ubpack</code> is a zip with a fixed, tiny shape: a manifest, a token table, one JSON
    file per object, and optional assets. It is data — never code.
  </p>
  <pre class="code" style="overflow:auto"><code>manifest.json          identity, hosts, declared objects
tokens.json            colours · radius · motion, the family's own slot names
objects/&lt;object&gt;.json  one file per designable thing
assets/…               fonts, svg, png, qmg</code></pre>
  <ul class="features">
    <li><strong>Checked twice, by two implementations.</strong> The app validates a pack before it writes it and again before it applies it; the reference validator on the build machine checks the same rules. They are cross-checked against each other — one of them caught a real bug where the phone produced a pack that looked fine and wasn't.</li>
    <li><strong>Deterministic output.</strong> Sorted entries, fixed timestamps: the same design always produces the same bytes and the same SHA-256.</li>
    <li><strong>Refused by construction:</strong> executable files, absolute paths, <code>..</code> traversal, duplicate zip entries, oversized assets, unknown properties, out-of-range numbers.</li>
  </ul>

  <h2 class="sec-title">the host</h2>
  <p class="lead">
    PolyQon is the first host, and it applies a pack through its own theme engine rather than beside
    it — which is why the whole app follows, not just the accent colour.
  </p>
  <div class="cards">
    <article class="dl-card">
      <div class="dl-card-head"><h3 class="dl-name">What moves</h3><span class="dl-tag">live, on hardware</span></div>
      <ul class="dl-chips"><li>surfaces</li><li>accents</li><li>corner radius</li><li>card gradient</li><li>dock</li></ul>
      <ul class="features">
        <li><strong>The palette becomes a preset.</strong> The pack is injected into the app's preset list and applied, so every derived value — glows, shadows, the radius scale, the meta theme colour — follows.</li>
        <li><strong>Cards keep their rainbow.</strong> The per-card ramp interpolates the pack's six accents instead of flattening the page into one colour.</li>
        <li><strong>Card geometry from the pack:</strong> corner, padding and gradient applied where the app actually reads them.</li>
        <li><strong>Reversible by one switch.</strong> Developer mode on, pack active; off or "Remove pack", stock returns.</li>
      </ul>
    </article>
  </div>

  <h2 class="sec-title">the complexity, honestly</h2>
  <p class="lead">
    The part that took the work is not the colours. It is making a community format that cannot
    become a remote-control channel, and making forty-two different objects describable by one
    contract.
  </p>
  <ul class="features">
    <li><strong>42 objects across 6 hosts</strong> — PolyQon app, the SystemUI module, Hub, Manager, Home and the desktop line — each with the exact properties it accepts, its slots, its fallback and its bounds.</li>
    <li><strong>31 property kinds</strong>, closed sets only: colours (literal or token reference), gradients, bounded numbers, enums, slot order, fonts, assets. No expressions, no scripts, no network, no paths out of the pack.</li>
    <li><strong>Two validators and a negative test suite</strong> — sixteen cases that must fail for the right reason: unknown property, out-of-range number, object from an undeclared host, decreasing gradient stops, undefined token, malformed hex, executable payload, path traversal, hash mismatch, wrong schema.</li>
    <li><strong>Safety nets that were tested, not assumed</strong> — a file that isn't a pack at all is refused and the app stays on stock, with the reason visible in the log.</li>
  </ul>

  <h2 class="sec-title">where it is</h2>
  <div class="timeline">
    <div class="tl-item hot">
      <div class="tl-date">now<span class="hot-badge"><span class="led"></span>in testing</span></div>
      <div class="tl-body"><h2>PolyQon as the first host</h2><div class="tl-content"><p>Packs apply live on a real device: cards, gradient, corners and dock all follow, with Developer mode and "Remove pack" in Appearance.</p></div></div>
    </div>
    <div class="tl-item">
      <div class="tl-date">next few weeks</div>
      <div class="tl-body"><h2>More workspaces, one-tap import</h2><div class="tl-content"><p>More objects get their studio, the pack opens from anywhere with a tap, and the first community packs go to testers.</p></div></div>
    </div>
    <div class="tl-item">
      <div class="tl-date">after that</div>
      <div class="tl-body"><h2>The store, then the rest of the suite</h2><div class="tl-content"><p>Hub becomes the place to browse, preview and install packs — with a badge showing whether one is signed. Manager and Home follow as hosts.</p></div></div>
    </div>
    <div class="tl-item">
      <div class="tl-date">later</div>
      <div class="tl-body"><h2>SystemUI</h2><div class="tl-content"><p>Notification cards, quick tiles and the brightness slider — behind the module's boot guard and a one-tap restore.</p></div></div>
    </div>
  </div>

  <section class="wiki-banner" aria-label="status">
    <div class="wiki-banner-in">
      <h2 class="sec-title">not downloadable yet</h2>
      <p class="wiki-sub">The build carrying Design Packs is in testing and is not on the downloads page. When it ships, it will be the same signed update as everything else — and the studio plus the pack format go out with it.</p>
      <div class="dev-cta">
        <a class="btn" href="/community/">Follow the build</a>
        <a class="btn ghost" href="/journeys/">More journeys</a>
        <a class="btn ghost" href="/downloads/">What is available now</a>
      </div>
    </div>
  </section>
</article>
"""

INDEX = """
<nav class="crumb" aria-label="Breadcrumb"><a href="/">home</a><span>/</span><span>Journeys</span></nav>

<h1>Journeys</h1>
<p class="muted">Long builds, written up as they happen: the problem, the dead ends, and what actually worked on real hardware.</p>

<article class="content">
  <h2 class="sec-title">in progress</h2>
  <div class="cards">
    <article class="dl-card dl-card--polyqon">
      <div class="dl-card-head"><h3 class="dl-name">Design Packs</h3><span class="dl-tag">in development</span></div>
      <p class="dl-lead">A studio where you design your own clock, icons and cards, then install them into PolyQon.</p>
      <ul class="dl-chips"><li>42 objects</li><li>one pack file</li><li>checked twice</li><li>data only</li></ul>
      <p><a class="btn" href="/journeys/design-packs/">Read the journey →</a></p>
    </article>
  </div>

  <h2 class="sec-title">about this shelf</h2>
  <p class="lead">
    A journey is not a changelog. It is the honest record of a build that took weeks: what we tried,
    what failed on the device, and the one-line fix that made it work. Design Packs is the first one
    here because it is the biggest thing we have built that is not a rooting tool.
  </p>
</article>
"""


def main() -> None:
    detail_dir = PUBLIC / "journeys" / "design-packs"
    detail_dir.mkdir(parents=True, exist_ok=True)
    (detail_dir / "index.html").write_text(
        page(
            "Design Packs — a studio for the Unbolt suite",
            "Build your own status-bar clock, app icons and card layouts, then install them into PolyQon. In development, arriving in the next few weeks.",
            "/journeys/design-packs/",
            DETAIL,
        ),
        encoding="utf-8",
    )

    journeys_dir = PUBLIC / "journeys"
    journeys_dir.mkdir(parents=True, exist_ok=True)
    (journeys_dir / "index.html").write_text(
        page(
            "Journeys — Unbolt Inc.",
            "Long builds written up as they happen: the problem, the dead ends, and what worked on real hardware.",
            "/journeys/",
            INDEX,
        ),
        encoding="utf-8",
    )
    print("built /journeys/ and /journeys/design-packs/")


if __name__ == "__main__":
    main()
