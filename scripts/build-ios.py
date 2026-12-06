#!/usr/bin/env python3
"""Build the /ios/ section of the site from one template.

Run: python3 scripts/build-ios.py
Output: public/ios/{index,bootchain,jailbreaks,firmware,research}/index.html
        public/ios/ios.css
"""
import pathlib
import html

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / "public" / "ios"

NAV = [
    ("/", "Log", "log"),
    ("/devices/", "Wiki", "wiki"),
    ("/methods/", "Rooting", "root"),
    ("/ios/", "iOS", "ios"),
    ("/evidence/", "Android", "android"),
    ("/downloads/", "Downloads", "dl"),
    ("/community/", "Community", "community"),
    ("/credits/", "Credits", "credits"),
    ("/search/", "Search", "search"),
    ("/breakthroughs/", "Wins", "wins"),
    ("/about/", "About", "about"),
]

ICONS = {
    "log": '<path d="M3 10.5 12 3l9 7.5M5 9.5V21h14V9.5"/>',
    "wiki": '<rect x="7" y="3" width="10" height="18" rx="2"/><path d="M10.5 17.5h3"/>',
    "root": '<path d="M13.5 2 3 14h7.5L9 22l10.5-12H12z"/>',
    "ios": '<rect x="6" y="2.5" width="12" height="19" rx="3"/><path d="M8.5 5.5h7M10.5 19h3"/>',
    "android": '<rect x="4" y="9" width="16" height="11" rx="2"/><path d="M8 6.5 6 3M16 6.5 18 3M9.5 13.5h.01M14.5 13.5h.01M9 17.5h6"/>',
    "dl": '<path d="M12 4v10m0 0 4.5-4.5M12 14 7.5 9.5M4 17.5v2a1.5 1.5 0 0 0 1.5 1.5h13a1.5 1.5 0 0 0 1.5-1.5v-2"/>',
    "community": '<circle cx="9" cy="8" r="3"/><path d="M3.5 19a5.5 5.5 0 0 1 11 0"/><circle cx="17" cy="9" r="2.5"/><path d="M15.5 14.5a4.5 4.5 0 0 1 5 4.5"/>',
    "credits": '<path d="m12 3 2.7 5.6 6.3.8-4.6 4.3 1.2 6.3L12 17l-5.6 3 1.2-6.3L3 9.4l6.3-.8z"/>',
    "search": '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 5 5"/>',
    "wins": '<path d="M8 4h8v5a4 4 0 0 1-8 0z"/><path d="M8 5H5v2a3 3 0 0 0 3 3M16 5h3v2a3 3 0 0 1-3 3"/><path d="M12 13v4M9 20h6"/>',
    "about": '<circle cx="12" cy="12" r="9"/><path d="M12 10.5v5.5M12 7.5h.01"/>',
}


def dock(active: str) -> str:
    out = ['<nav class="dock" id="dock" aria-label="Primary">',
           '  <span class="dock-pill" aria-hidden="true"></span>']
    for href, label, key in NAV:
        cur = ' aria-current="page"' if key == active else ""
        out.append(
            f'  <a data-dock="{key}" href="{href}"{cur}>'
            f'<svg viewBox="0 0 24 24" aria-hidden="true">{ICONS[key]}</svg>'
            f'<span class="dock-label">{label}</span></a>'
        )
    out.append("</nav>")
    return "\n".join(out)


def page(slug: str, title: str, desc: str, body: str, canon: str) -> str:
    # SERP titles get cut around 60-70 chars; drop the brand tail before that happens.
    doc_title = f"{title} — Unbolt Inc."
    if len(doc_title) > 70:
        doc_title = title
    return f"""<!DOCTYPE html>
<html data-theme="ios" lang="en">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'self'; script-src 'self' https://static.cloudflareinsights.com; worker-src 'self'; img-src 'self' data:; manifest-src 'self'; connect-src 'self' https://cloudflareinsights.com; base-uri 'none'; form-action 'self'">
    <title>{html.escape(doc_title)}</title>
    <meta name="description" content="{html.escape(desc)}">
    <meta property="og:title" content="{html.escape(title)} — Unbolt Inc.">
    <meta property="og:description" content="{html.escape(desc)}">
    <meta property="og:type" content="website">
    <meta property="og:url" content="https://www.getyahrootback.com{canon}">
    <meta property="og:image" content="https://www.getyahrootback.com/assets/og.png">
    <meta name="twitter:card" content="summary_large_image">
    <link rel="stylesheet" href="/assets/style.css?v=130">
    <link rel="stylesheet" href="/ios/ios.css?v=1">
    <link rel="stylesheet" href="/assets/light.css?v=1" media="(prefers-color-scheme: light)" data-unbolt-light="1">
    <script src="/assets/theme.js?v=4"></script>
    <link rel="icon" type="image/png" href="/assets/favicon.png">
    <meta name="theme-color" content="#0b0d10">
    <link rel="manifest" href="/manifest.webmanifest">
    <link rel="alternate" type="application/atom+xml" title="Unbolt — updates" href="/feed.xml">
    <link rel="alternate" type="application/atom+xml" title="Unbolt — releases" href="/releases.xml">
    <meta name="color-scheme" content="dark light">
    <link rel="apple-touch-icon" href="/assets/icon-192.png">
    <link rel="canonical" href="https://www.getyahrootback.com{canon}">
  </head>
  <body class="ios-body">
    <a class="skip-link" href="#main-content">Skip to content</a>
    {dock("ios")}
    <div class="aurora-particles"></div>
    <header class="topbar">
      <div class="topbar-in">
        <a class="logo" href="/"><span class="logo-prompt">$</span> unbolt<span class="caret">.</span><span class="logo-sub">inc</span></a>
        <span class="ios-flag"><span class="ios-dot" aria-hidden="true"></span><b>iOS</b>&nbsp;lab notebook</span>
        <span class="live" title="active research">live<span class="led"></span></span>
      </div>
    </header>
    <main class="page ios-page" id="main-content">
      <article class="content ios-content">
{body}
      </article>
    </main>
    <footer class="footer">
      <div class="footer-in">
        <div class="footer-company">
          Unbolt Lab (GetYahRootBack) · GPL-3.0 · built by hand, tested on real phones
        </div>
        <div>
          <span class="logo-prompt">$</span> All research is tested on our own hardware. We document root and bootloader workflows so you can unlock devices you own.
        </div>
        <div class="footer-links">
          <a href="/ios/">iOS</a>
          <a href="/devices/">Devices</a>
          <a href="/methods/">Rooting</a>
          <a href="/downloads/">Downloads</a>
          <a href="/community/">Community</a>
          <a href="/search/">Search</a>
          <a href="/about/">About</a>
          <a href="/corrections/">Corrections</a>
          <a href="/security/">Security</a>
          <a href="/privacy/">Privacy</a>
        </div>
      </div>
    </footer>
    <script src="/assets/site.js?v=47" defer></script>
    <script src="/assets/lightbox.js?v=1" defer></script>
  </body>
</html>
"""


PAGES = []


def _surface_page():
    """Render the kernel attack-surface inventory from real extracted data."""
    import json
    data_path = OUT / "surface" / "surface.json"
    if not data_path.exists():
        return None
    d = json.loads(data_path.read_text(encoding="utf-8"))
    uc = d["userclients"]
    svc = d["services"]
    items = "\n".join(f'        <li><code>{html.escape(n)}</code></li>' for n in uc)
    body = f"""
<section class="ios-hero">
  <p class="ios-kicker">Attack surface</p>
  <h1>{len(uc)} UserClient classes, {len(svc)} services — counted, not estimated.</h1>
  <p class="ios-lede">
    Extracted from the kernel's own strings ({html.escape(d["kernel"])}). This is the set of
    kernel objects a userland process can try to reach. Being on this list is not a vulnerability;
    it is a starting map.
  </p>
</section>

<section class="ios-card">
  <h2>How this was produced</h2>
  <ol class="ios-steps">
    <li>Download only the kernelcache from the IPSW, using HTTP range requests instead of the {6.17} GB image.</li>
    <li>Unwrap IM4P, then LZFSE, to a Mach-O kernel.</li>
    <li>Extract strings and select class-like names matching <code>[IO|Apple]…UserClient</code> and <code>…Service/Controller/Driver</code>.</li>
    <li>Publish the raw list alongside the source kernel build so anyone can re-check it.</li>
  </ol>
  <p class="ios-note">
    What this does <b>not</b> tell you: which ones a sandboxed app can open without an entitlement,
    and which have memory-safety bugs. Those are the next two filters, and they need per-class work.
  </p>
</section>

<section class="ios-card">
  <h2>UserClient classes</h2>
  <ul class="ios-listname">
{items}
  </ul>
</section>

<section class="ios-card">
  <h2>What the next filter looks like</h2>
  <p>
    For each class: does it have an <code>externalMethod</code> dispatch table, does it copy
    userland structs, and is the owning service reachable from a sandboxed process. A class with no
    external methods cannot be attacked from userland no matter how many bugs it has.
  </p>
</section>
"""
    return body




def add(slug, title, desc, body):
    canon = "/ios/" + (slug + "/" if slug else "")
    PAGES.append((slug, page(slug, title, desc, body, canon)))


# ---------------------------------------------------------------- overview
add("", "iOS lab — boot chain, firmware and jailbreak status", """What actually works on Apple hardware, device by device: the boot chain that decides it, the firmware versions that changed the rules, and an honest table of which jailbreaks exist — including the ones that are dead.""", """
<section class="ios-hero">
  <p class="ios-kicker">iOS lab</p>
  <h1>Apple devices, same rules as the Android side: tested, sourced, no hype.</h1>
  <p class="ios-lede">
    Everything here was either run on hardware we own or is cited to the primary source.
    Where something is reported but unverified we say so. Where a jailbreak is dead, we say that too.
  </p>
  <div class="ios-chips">
    <a class="ios-chip" href="/ios/devices/">Device wiki</a>
    <a class="ios-chip" href="/ios/bootchain/">Boot chain</a>
    <a class="ios-chip" href="/ios/firmware/">Firmware matrix</a>
    <a class="ios-chip" href="/ios/jailbreaks/">Jailbreak methods</a>
    <a class="ios-chip" href="/ios/method/">How we hunt</a>
    <a class="ios-chip" href="/ios/surface/">Attack surface</a>
    <a class="ios-chip" href="/ios/research/">Our findings</a>
  </div>
</section>

<section class="ios-card">
  <h2>Device wiki</h2>
  <p>
    Every iPhone identifier Apple ever shipped, on one page each: the SoC, the cpid, whether a bootrom
    bug exists, the last iOS it can run, and the full firmware list with signing state taken from
    <a href="https://api.ipsw.me/" rel="nofollow noopener">ipsw.me</a>.
  </p>
  <p>
    <a class="ios-chip" href="/ios/devices/">Open the iPhone device wiki →</a>
  </p>
  <p class="ios-note">
    Filter by name, cpid or bootrom, or jump straight to the checkm8 set. cpids we cannot map
    confidently are marked <code>unknown (UNVERIFIED)</code> instead of guessed.
  </p>
</section>

<section class="ios-card">
  <h2>The one fact that decides everything</h2>
  <p>
    iPhone jailbreaks split on a single question: <b>is there a bootrom bug?</b>
    <code>checkm8</code> is a USB DFU vulnerability in Apple's SecureROM affecting
    <b>A5 through A11</b>. It cannot be patched by software, so those devices stay exploitable forever —
    and A11 (iPhone 8 / 8 Plus / X) is the last one.
  </p>
  <p>
    From <b>A12 onward</b> there is no public bootrom bug. Every jailbreak there has to get kernel
    read/write through a userland exploit chain, on a specific firmware, before Apple ships a fix.
    That is why the A12+ table is short and version-specific while the checkm8 table is long.
  </p>
</section>

<section class="ios-card">
  <h2>Device matrix</h2>
  <table class="ios-table">
    <thead><tr><th>SoC</th><th>Examples</th><th>Bootrom bug</th><th>What that means</th></tr></thead>
    <tbody>
      <tr><td>A5–A9</td><td>4S … 6s, SE1, iPad 5</td><td>checkm8</td><td>tethered-style boot via USB host; mature tooling</td></tr>
      <tr><td>A10</td><td>iPhone 7 / 7 Plus, iPad 6</td><td>checkm8</td><td>same, plus SEP handling</td></tr>
      <tr><td><b>A11</b></td><td><b>iPhone 8 / 8 Plus / X</b></td><td>checkm8</td><td>last bootrom-exploitable iPhone; passcode must be off</td></tr>
      <tr><td>A12–A16</td><td>XS … iPhone 14/15 family</td><td>none public</td><td>userland jailbreaks, firmware- and version-gated</td></tr>
      <tr><td>A17+</td><td>15 Pro and later</td><td>none public</td><td>no public full jailbreak as of writing; tweak-side only</td></tr>
    </tbody>
  </table>
  <p class="ios-note">
    A12+ rows are the honest state of the public scene, not a verdict on what is possible with
    enough research.
  </p>
</section>

<section class="ios-card">
  <h2>What "persistent" really means on iPhone</h2>
  <p>
    There is no public untethered jailbreak for iOS 15 and later. checkm8 gives code execution
    from USB at every boot, so the exploit must be re-run from a computer each cold boot —
    that is <b>semi-tethered</b>. Anything on the device that survives a reboot is data, not
    executable state: the kernel patch lives in RAM only.
  </p>
  <p>
    The practical mitigations are on the host side: a script or a small USB host that runs
    <code>palera1n</code> the moment the device appears in DFU, and launchd daemons that bring
    services back the instant the jailbreak is up. Both are documented in
    <a href="/ios/research/">our findings</a>.
  </p>
</section>
""")

# ---------------------------------------------------------------- bootchain
add("bootchain", "The Apple boot chain, and what each stage blocks", """SecureROM to launchd: which stage checkm8 breaks, what SSV, cryptexes, AMFI and KIP protect, and why a patched kernel still can't persist.""", """
<section class="ios-hero">
  <p class="ios-kicker">Boot chain</p>
  <h1>Five stages, and exactly one of them is where checkm8 lands.</h1>
  <p class="ios-lede">Knowing which stage you can reach explains every "why doesn't it just stay jailbroken" question.</p>
</section>

<section class="ios-card">
  <h2>The chain</h2>
  <ol class="ios-steps">
    <li><b>SecureROM</b> (bootrom, in silicon) — first code to run, verifies and loads iBoot. Contains the USB DFU stack that checkm8 attacks.</li>
    <li><b>iBoot</b> — verifies the kernelcache and the device tree, applies boot arguments, enforces the boot policy (what may be booted, and in which mode).</li>
    <li><b>Kernel + kexts</b> — the XNU kernel, with code signing enforced by AMFI and, on newer SoCs, hardware-assisted integrity.</li>
    <li><b>launchd (PID 1)</b> — starts the system daemons from the sealed system volume.</li>
    <li><b>Userland</b> — apps, services, entitlements, sandbox.</li>
  </ol>
</section>

<section class="ios-card">
  <h2>Where checkm8 lands</h2>
  <p>
    checkm8 is a use-after-free in the SecureROM's USB DFU handling. From DFU the host gets
    arbitrary code execution <i>in the bootrom</i>, which is enough to upload a custom payload
    (<code>pongoOS</code>), patch the kernel in memory, boot it, and then have the host push a
    ramdisk or a patched rootfs.
  </p>
  <p>
    What it does <b>not</b> do is survive a power cycle. Nothing is written to the boot chain, so the
    next cold boot starts clean and the host has to do it again. That is the entire reason
    checkm8 jailbreaks are called semi-tethered.
  </p>
  <table class="ios-table">
    <thead><tr><th>Stage</th><th>checkm8 reach</th><th>Persists?</th></tr></thead>
    <tbody>
      <tr><td>SecureROM</td><td>yes — code exec</td><td>no (ROM is immutable)</td></tr>
      <tr><td>iBoot</td><td>yes — via pongoOS hand-off</td><td>no (signature-checked)</td></tr>
      <tr><td>Kernel in RAM</td><td>yes — patched live</td><td>no (RAM only)</td></tr>
      <tr><td>Sealed system volume</td><td>read-only by policy</td><td>no (seal verified)</td></tr>
      <tr><td>Data volume</td><td>writable</td><td>yes — but nothing executes from it at boot</td></tr>
    </tbody>
  </table>
</section>

<section class="ios-card">
  <h2>What protects the rest</h2>
  <dl class="ios-defs">
    <dt>APFS seal / SSV</dt>
    <dd>The system volume is a signed snapshot. Rootful jailbreaks therefore cannot write to it;
        they mount a separate "fakefs" volume over <code>/</code> instead.</dd>
    <dt>Cryptexes (iOS 16+)</dt>
    <dd>Parts of the OS ship as separate, separately-verified volumes mounted under
        <code>/System/Cryptexes</code>, which are symlinks into
        <code>/private/preboot/Cryptexes</code>. A hand-built rootfs that misses the
        <code>/private/preboot</code> mount point cannot resolve them — this is the exact failure we
        diagnosed in <a href="/ios/research/">our findings</a>.</dd>
    <dt>AMFI + trust cache</dt>
    <dd>Kernel-level code signing. Executables must be signed, or be listed in a trust cache that only
        entitled processes may load.</dd>
    <dt>CoreTrust / libmis</dt>
    <dd>The userland half of signature validation. Bugs here (the "multiple signers" bug) are what
        TrollStore exploited — and why it stops at 16.6.1 / 16.7 RC / 17.0.</dd>
    <dt>PAC / PPL / KIP</dt>
    <dd>Pointer authentication, page-level protection and kernel integrity enforcement on newer SoCs;
        they turn "write kernel memory" from a one-shot into a research project.</dd>
    <dt>SEP / AKS</dt>
    <dd>Separate security processor holding keys. Userland jailbreaks do not reach it, which is why
        passcode/biometric state behaves differently on A11 versus A12+.</dd>
  </dl>
</section>
""")

# ---------------------------------------------------------------- jailbreaks
add("jailbreaks", "Jailbreak methods by era — what works, and what is dead", """palera1n, checkra1n, Dopamine, TrollStore, roothide: which devices, which firmware, rootless vs rootful, and where each one stops.""", """
<section class="ios-hero">
  <p class="ios-kicker">Methods</p>
  <h1>Every public method, with the version range it actually covers.</h1>
  <p class="ios-lede">A jailbreak name means nothing without a firmware range. This table is the short version of that.</p>
</section>

<section class="ios-card">
  <h2>checkm8 era (A5–A11)</h2>
  <table class="ios-table">
    <thead><tr><th>Tool</th><th>Devices</th><th>Firmware</th><th>Mode</th></tr></thead>
    <tbody>
      <tr>
        <td><b>palera1n</b></td><td>A8–A11 (arm64)</td><td>iOS 15 and newer</td>
        <td>rootless (default) or rootful via a fakefs volume; semi-tethered</td>
      </tr>
      <tr>
        <td><b>checkra1n</b></td><td>A7–A11</td><td>up to iOS 14.x (final release 0.12.4)</td>
        <td>rootful; semi-tethered; historical</td>
      </tr>
      <tr>
        <td><b>roothide</b> builds</td><td>A8–A11</td><td>iOS 15–17 where a palera1n base exists</td>
        <td>rootless-style bootstrap with detection hardening</td>
      </tr>
    </tbody>
  </table>
  <p class="ios-note">
    A11 caveat: the passcode must stay disabled while jailbroken (iOS 16 wants a reset first).
    This is a hardware/SEP consequence, not a bug in the tool.
  </p>
</section>

<section class="ios-card">
  <h2>A12+ era (userland exploits)</h2>
  <table class="ios-table">
    <thead><tr><th>Tool</th><th>Devices</th><th>Firmware</th><th>Notes</th></tr></thead>
    <tbody>
      <tr>
        <td><b>Dopamine</b></td><td>A12–A16</td><td>iOS 15.0–16.6.1 (plus 17.0 on some devices)</td>
        <td>rootless, semi-untethered (keeps state across userspace restarts)</td>
      </tr>
      <tr>
        <td><b>TrollStore</b></td><td>A12+ and A11 alike</td>
        <td>14.0b2–16.6.1, 16.7 RC (20H18), 17.0</td>
        <td>permasigned <i>apps</i>, not a jailbreak; <b>never</b> 16.7.x or 17.0.1+</td>
      </tr>
      <tr>
        <td><b>roothide Bootstrap</b></td><td>A8–A17</td>
        <td>iOS 15.0–17.0, <b>excluding 16.7.x</b></td>
        <td>needs TrollStore to install</td>
      </tr>
      <tr>
        <td><b>Dopamine (iOS 26)</b></td><td>"if your iPhone is old enough"</td>
        <td>iOS 26.0–26.1 reported</td>
        <td><span class="ios-flag-inline">reported</span> press coverage only; verify on your own device</td>
      </tr>
    </tbody>
  </table>
</section>

<section class="ios-card">
  <h2>Rootless vs rootful, in one paragraph</h2>
  <p>
    <b>Rootless</b> keeps the OS volume untouched and installs into a prefix (for palera1n,
    <code>/var/jb</code> on the data volume). Safer, works on more firmware, and it is where tweak
    development went. <b>Rootful</b> mounts a writable copy of the system volume over <code>/</code>
    (palera1n calls it a fakefs) — the classic model, more compatible with old tweaks, but it costs
    several GB, needs the volume built correctly, and on iOS 16 it has to deal with cryptexes.
  </p>
</section>

<section class="ios-card">
  <h2>What we do not recommend</h2>
  <ul class="ios-list">
    <li>TrollStore on 16.7.x or newer — it is not "hard", it is unsupported; the CoreTrust bug is fixed.</li>
    <li>Mixing bootstrap families (procursus and roothide) on one device.</li>
    <li>Any "untether" claim for iOS 15+ — there is no public untether; treat the claim as a red flag.</li>
  </ul>
</section>
""")

# ---------------------------------------------------------------- firmware
add("firmware", "Firmware matrix — the versions that changed the rules", """iOS versions that matter for jailbreaking: SSV, cryptexes, the TrollStore ceiling, and which releases closed which door.""", """
<section class="ios-hero">
  <p class="ios-kicker">Firmware</p>
  <h1>The handful of releases that decided what is possible.</h1>
  <p class="ios-lede">Apple closes doors quietly. These are the ones with jailbreak consequences.</p>
</section>

<section class="ios-card">
  <h2>Timeline</h2>
  <table class="ios-table">
    <thead><tr><th>Release</th><th>Change</th><th>Jailbreak consequence</th></tr></thead>
    <tbody>
      <tr><td>iOS 11</td><td>APFS sealed system volume</td><td>ends "just write to /" rootful installs without a workaround</td></tr>
      <tr><td>iOS 12–14</td><td>checkm8 era tooling matures</td><td>checkra1n covers A7–A11</td></tr>
      <tr><td>iOS 15.0</td><td>palera1n support begins</td><td>rootless becomes the norm for A8–A11</td></tr>
      <tr><td>iOS 16</td><td>cryptexes split the OS across volumes</td><td>rootful fakefs must handle <code>/System/Cryptexes</code> → <code>/private/preboot</code></td></tr>
      <tr><td>iOS 16.6.1</td><td>CoreTrust multi-signer bug still present</td><td>last TrollStore-friendly release</td></tr>
      <tr><td>iOS 16.7 RC (20H18)</td><td>the exception in 16.7</td><td>TrollStore works here and nowhere else in 16.7</td></tr>
      <tr><td>iOS 16.7.x (final)</td><td>CoreTrust fix</td><td>no TrollStore, no Bootstrap; palera1n rootless still works on A11</td></tr>
      <tr><td>iOS 17.0</td><td>last CoreTrust-window release</td><td>final TrollStore-compatible version</td></tr>
      <tr><td>iOS 17.0.1+ / 18+</td><td>hardened userland, PAC/KIP everywhere</td><td>no public full jailbreak for modern devices</td></tr>
    </tbody>
  </table>
</section>

<section class="ios-card">
  <h2>Signing, blobs, downgrades</h2>
  <p>
    Apple signs firmware per device and stops signing old versions quickly. SHSH2 blobs let you
    restore to a version you saved while it was signed — <b>only</b> if your device's signing rules
    and the nonce line up. checkm8 devices are special: they can be booted into a ramdisk regardless,
    which is why tethered downgrades exist for A11 and older.
  </p>
  <p class="ios-note">
    Bottom line for A11: you can move firmware with a host and the right blobs, but every boot still
    needs the host. Downgrading does not buy persistence.
  </p>
</section>

<section class="ios-card">
  <h2>Build numbers we have on this bench</h2>
  <table class="ios-table">
    <thead><tr><th>Device</th><th>Version</th><th>Build</th><th>State</th></tr></thead>
    <tbody>
      <tr><td>iPhone10,3 (iPhone X, A11)</td><td>16.7.14</td><td>20H370</td><td>rootful working (see findings)</td></tr>
      <tr><td>iPhone14,7 (iPhone 14, A15)</td><td>26.2.1</td><td>23C71</td><td>no public jailbreak; no checkm8; 26.0/26.1 unsigned</td></tr>
      <tr><td colspan="4" class="ios-muted">both units are in the lab; more added as they come through</td></tr>
    </tbody>
  </table>
</section>
""")

# ---------------------------------------------------------------- research
add("method", "How we hunt — method before claims", """How this lab looks for iOS bugs: the exploit-chain model, the surfaces worth attacking, the techniques we actually use, and the rules that keep the write-ups honest.""", """
<section class="ios-hero">
  <p class="ios-kicker">Method</p>
  <h1>Nobody finds a kernel bug by wanting one. They find it by narrowing the search.</h1>
  <p class="ios-lede">
    This page documents how we work, so the results elsewhere can be judged against a method
    instead of taken on faith.
  </p>
</section>

<section class="ios-card">
  <h2>The chain model</h2>
  <p>Modern iOS does not fall to one bug. A jailbreak is a chain, and each link needs its own bug:</p>
  <ol class="ios-steps">
    <li><b>Userland code execution</b> in a reachable context — WebKit is the classic, but a sandboxed daemon with a network or file parser works too.</li>
    <li><b>Kernel read/write</b> — usually a memory-safety bug in an IOKit user-client or a Mach message path, giving controlled read/write or a strong info leak.</li>
    <li><b>Bypass code signing / page protection</b> — AMFI, PPL and, on newer SoCs, KIP; without this you have kernel rw that cannot run unsigned code.</li>
    <li><b>Persistence</b> — the part everyone forgets: on a stock boot nothing on the data volume executes, so a chain that survives reboot needs more than the chain.</li>
  </ol>
</section>

<section class="ios-card">
  <h2>Surfaces worth attacking</h2>
  <table class="ios-table">
    <thead><tr><th>Surface</th><th>Why it is interesting</th><th>Why it is hard</th></tr></thead>
    <tbody>
      <tr><td>WebKit / JavaScriptCore</td><td>full parser, attacker-controlled input, historically the richest source of first-stage bugs</td><td>hardened, heavily fuzzed by everyone, JIT cages</td></tr>
      <tr><td>IOKit user-clients</td><td>structs copied from userland straight into kernel decision-making; GPU/ANE/camera drivers churn between releases</td><td>needs entitlements for many clients; PAC on vtables</td></tr>
      <tr><td>Mach message / IPC</td><td>complex type descriptors, port rights, out-of-line data</td><td>long-audited core code</td></tr>
      <tr><td>Network stack</td><td>pre-auth reachable from the LAN or the baseband</td><td>NECP/segment routing, tight review</td></tr>
      <tr><td>Kernel extensions added per SoC</td><td>new silicon = new code paths, least reviewed</td><td>needs the right hardware to test</td></tr>
    </tbody>
  </table>
</section>

<section class="ios-card">
  <h2>Techniques, in the order we use them</h2>
  <dl class="ios-defs">
    <dt>1. Kernelcache differential</dt>
    <dd>Download two kernelcaches for the same device, unwrap IM4P/LZFSE, diff functions and strings.
        What Apple changed is a map of what was wrong. This is how most n-day chains begin, and it needs
        no device access at all.</dd>
    <dt>2. Attack-surface inventory</dt>
    <dd>Enumerate every IOKit service and Mach endpoint a sandboxed process can reach on a specific
        build. The list is finite, changes between releases, and nobody publishes it cleanly.</dd>
    <dt>3. Static review of the changed code</dt>
    <dd>Read the patched function, work out the bug class (overflow, UAF, type confusion), and decide
        whether the input is attacker-controlled at that point.</dd>
    <dt>4. Instrumentation</dt>
    <dd>Developer Mode plus a debugger/Frida on real hardware, to confirm reachability and to catch the
        crash when the hypothesis is right.</dd>
    <dt>5. Fuzzing</dt>
    <dd>Only after 1–4 point somewhere specific. Coverage-guided fuzzing of a whole kernel is a waste of
        a month; fuzzing one parser that a diff made suspicious is often a day.</dd>
  </dl>
</section>

<section class="ios-card">
  <h2>What we publish, and what we do not</h2>
  <ul class="ios-list">
    <li><b>Published:</b> method, hashes, diffs, panics, screenshots of command output, negative results.</li>
    <li><b>Published:</b> "this looks reachable" — always marked as an assessment, never as a working exploit.</li>
    <li><b>Not published:</b> exploit code, weaponised primitives, or anything that turns a finding into a
        tool for someone else's device.</li>
    <li><b>Rule of thumb:</b> if a sentence would still be true after we were wrong about everything else,
        it belongs in the write-up. If it only works because we want it to, it gets deleted.</li>
  </ul>
</section>

<section class="ios-card">
  <h2>Status on this bench</h2>
  <table class="ios-table">
    <thead><tr><th>Step</th><th>State</th></tr></thead>
    <tbody>
      <tr><td>Kernelcache extraction by HTTP range request (no full IPSW)</td><td>working — 16.7.14 kernel pulled, 18 MB of a 6.17 GB image</td></tr>
      <tr><td>AMFI / signing surface mapped on 16.7.14</td><td>done — see <a href="/ios/research/">findings</a></td></tr>
      <tr><td>26.1 → 26.2.1 kernel differential (A15)</td><td>done — one CVE in the window (CVE-2025-46285, already fixed on our build); CoreTrust unchanged</td></tr>
      <tr><td>Attack-surface inventory, 16.7.14 kernel</td><td>counted from the kernel's own strings: <b>152 UserClient classes</b>, 292 service/controller/driver classes</td></tr>
      <tr><td>Attack-surface inventory for A15 / 26.2.1</td><td>queued behind the differential</td></tr>
      <tr><td>Instrumented device (Developer Mode + debugger)</td><td>blocked — unit is unactivated</td></tr>
    </tbody>
  </table>
  <p class="ios-note">
    A chain needs every link. We are at the first link and saying so.
  </p>
</section>
""")

add("research", "Our findings — rootful on 16.7.14/A11 and signing", """A measured rootful result on an A11 device running iOS 16.7.14, the kernel panic that explains earlier failures, and a negative result on AMFI boot-arg bypasses.""", """
<section class="ios-hero">
  <p class="ios-kicker">Our findings</p>
  <h1>Rootful on iOS 16.7.14 / A11 — measured, with the panic that explains it.</h1>
  <p class="ios-lede">
    Public issues on this firmware conclude "the KPF lacks 16.7.14 patches". That is not what the
    device says. Here is the panic, the cause and the fix, all from our own hardware.
  </p>
</section>

<section class="ios-card ios-finding">
  <h2>1. The failure signature</h2>
  <p>Every rootful attempt rebooted to stock. The device recorded why:</p>
  <pre class="ios-code">panic(cpu 5 caller 0xfffffff01cee5424): initproc failed to start
  -- exit reason namespace 35 subcode 0x1
  description: failed to stat cryptex1 canary: 9</pre>
  <p>
    Source: <code>/var/mobile/Library/Logs/CrashReporter/panic-full-*.ips</code> on the device.
  </p>
</section>

<section class="ios-card ios-finding">
  <h2>2. The cause</h2>
  <p>
    On iOS 16 the rootfs carries
    <code>/System/Cryptexes/OS -&gt; ../../private/preboot/Cryptexes/OS</code>.
    With a fakefs mounted as <code>/</code>, that relative link resolves <i>inside the fakefs</i>.
    A fakefs without the <code>/private/preboot</code> mount-point directory (and
    <code>/private/var</code>, <code>/private/xarts</code>) cannot resolve it, so launchd cannot
    stat the cryptex canary and the kernel panics before userspace comes up.
  </p>
</section>

<section class="ios-card ios-finding">
  <h2>3. The fix</h2>
  <ol class="ios-steps">
    <li>Mount the existing fakefs volume read-write (<code>mount_apfs -o rw /dev/disk1s8 /var/jb/mnt</code>).</li>
    <li>Complete the rootfs copy with the boot binpack's <code>tar</code>, skipping mount contents.</li>
    <li>Create the mount points: <code>mkdir -p private/var private/preboot private/xarts dev cores</code>.</li>
    <li>Unmount, then boot rootful: <code>palera1n -f</code>.</li>
    <li>Remount writable after boot: <code>mount -u -w /</code> (jbinit mounts the fakefs read-only).</li>
  </ol>
  <p>Verified result on our device:</p>
  <pre class="ios-code">/                 -&gt; /dev/disk1s8   (apfs, fakefs)
 /private/preboot -&gt; /dev/disk1s6
 /private/xarts   -&gt; /dev/disk1s3
 /private/var     -&gt; /dev/disk1s2
 bypass daemon: 467  0  com.bypass.mobileactivationd
 ActivationState: FactoryActivated</pre>
</section>

<section class="ios-card ios-finding">
  <h2>4. Negative result: AMFI boot-args</h2>
  <p>
    We extracted the 16.7.14 kernelcache (HTTP range request, 18 MB of a 6.17 GB IPSW) and checked
    the usual shortcuts:
  </p>
  <ul class="ios-list">
    <li><code>amfi_get_out_of_my_way</code> — <b>not present</b> in this kernel at all.</li>
    <li>The real lever is <code>cs_enforcement_disable</code>, gated on
        <code>_PE_i_can_has_debugger</code>, which is false on production hardware.</li>
    <li>Static trust cache, entitled-only trust-cache loading, SEP-backed signing and in-kernel
        CoreTrust are all present.</li>
  </ul>
  <p>
    Conclusion: NVRAM boot-args are not a signing bypass on this device. NVRAM itself is writable and
    survives reboot (we proved that with a marker variable), but it does not buy code execution at boot.
  </p>
</section>

<section class="ios-card ios-finding">
  <h2>6. iOS 26.1 → 26.2.1 on A15: what the diff actually shows</h2>
  <p>
    Same method, different phone (iPhone 14, A15, 26.2.1 / 23C71). Kernelcaches pulled by HTTP
    range request, IM4P unwrapped, LZFSE decompressed (64.4 MB Mach-O each), then compared.
  </p>
  <table class="ios-table">
    <thead><tr><th>Observation</th><th>Detail</th></tr></thead>
    <tbody>
      <tr><td>Structure</td><td>full rebuild — 2,562 of 2,563 text pages differ, so byte diffing cannot localise a function</td></tr>
      <tr><td>Kexts</td><td>265 both sides, none added or removed, 58 changed version or size</td></tr>
      <tr><td>CVE in window</td><td><b>CVE-2025-46285</b> — kernel, app→root, integer overflow via 64-bit timestamps. Fixed before our build, so present in the diff but <b>not</b> exploitable here</td></tr>
      <tr><td>AMFI</td><td>+2,544 bytes, 75 new bundle-ID policy strings (incl. a WebKit "EnhancedSecurity" identifier)</td></tr>
      <tr><td>Sandbox</td><td>+13,616 bytes of profile/allow-list data</td></tr>
      <tr><td>CoreTrust</td><td><b>unchanged</b> — same version, size and strings</td></tr>
      <tr><td>SEP / corecrypto</td><td>PRNG reseed path, FIPS integrity check — not app-reachable</td></tr>
    </tbody>
  </table>
  <p class="ios-note">
    Honest reading: this window contains nothing usable on 26.2.1. The productive direction is the
    opposite one — diff <i>newer</i> firmware against the build you run, because those are the bugs
    you still have.
  </p>
</section>

<section class="ios-card ios-finding">
  <h2>5. Hazards worth publishing</h2>
  <ul class="ios-list">
    <li><b>Never</b> mount the sealed system snapshot on a live device
        (<code>mount_apfs -s com.apple.os.update-…</code>) — it deadlocked ours: SSH, AFC and
        lockdownd all stopped responding, and recovery needed a hard reset plus a re-jailbreak.</li>
    <li><code>launchctl reboot</code> with no argument reboots immediately and costs the jailbreak.</li>
    <li>The jailbreak is semi-tethered regardless of any of this; plan the host side accordingly.</li>
  </ul>
</section>
""")


CSS = """/* iOS lab — Apple-flavoured layer on top of the site theme */
:root{
  --ios-blue:#0a84ff; --ios-teal:#40c8e0; --ios-violet:#8b5cf6;
  --ios-bg:#0b0d10; --ios-card:rgba(255,255,255,.045); --ios-line:rgba(255,255,255,.10);
  --ios-text:#e8ecf3; --ios-muted:#9aa6b6; --ios-mono:ui-monospace,SFMono-Regular,Menlo,monospace;
}
html[data-theme="ios"]{ --aurora-1:#0a84ff; --aurora-2:#8b5cf6; --aurora-3:#40c8e0; }
.ios-body{
  background:
    radial-gradient(1100px 520px at 12% -10%, rgba(10,132,255,.16), transparent 60%),
    radial-gradient(900px 500px at 88% 4%, rgba(139,92,246,.14), transparent 62%),
    var(--ios-bg);
}
.ios-flag{
  display:inline-flex; align-items:center; gap:.45rem; font-size:.76rem; letter-spacing:.02em;
  color:var(--ios-muted); border:1px solid var(--ios-line); border-radius:999px;
  padding:.28rem .7rem; background:rgba(255,255,255,.03);
}
.ios-dot{ width:8px; height:8px; border-radius:50%; background:var(--ios-blue); box-shadow:0 0 12px var(--ios-blue); }
.ios-content{ max-width:1000px; margin:0 auto; padding:0 1rem 4rem; }
.ios-hero{ padding:2.6rem 0 1.2rem; }
.ios-kicker{
  font-size:.74rem; text-transform:uppercase; letter-spacing:.18em; color:var(--ios-blue);
  margin:0 0 .6rem;
}
.ios-hero h1{
  font-size:clamp(1.7rem,4.4vw,2.6rem); line-height:1.12; margin:0 0 .8rem; letter-spacing:-.02em;
  color:var(--ios-text);
}
.ios-lede{ color:var(--ios-muted); font-size:1.02rem; max-width:70ch; margin:0; }
.ios-chips{ display:flex; flex-wrap:wrap; gap:.5rem; margin:1.4rem 0 0; }
.ios-chip{
  font-size:.84rem; padding:.45rem .85rem; border-radius:999px; text-decoration:none;
  color:var(--ios-text); border:1px solid var(--ios-line);
  background:linear-gradient(180deg,rgba(255,255,255,.05),rgba(255,255,255,.015));
  transition:border-color .15s ease, transform .15s ease;
}
.ios-chip:hover{ border-color:var(--ios-blue); transform:translateY(-1px); }
.ios-card{
  background:var(--ios-card); border:1px solid var(--ios-line); border-radius:18px;
  padding:1.35rem 1.4rem; margin:1rem 0;
  box-shadow:0 1px 0 rgba(255,255,255,.04) inset, 0 18px 40px -30px rgba(0,0,0,.9);
}
.ios-card h2{
  font-size:1.06rem; margin:.1rem 0 .8rem; letter-spacing:-.01em; color:var(--ios-text);
}
.ios-card p, .ios-card li{ color:var(--ios-text); line-height:1.62; font-size:.95rem; }
.ios-card a{ color:var(--ios-blue); }
.ios-note{ color:var(--ios-muted) !important; font-size:.88rem !important; }
.ios-muted{ color:var(--ios-muted) !important; }
.ios-table{ width:100%; border-collapse:collapse; margin:.6rem 0 0; font-size:.9rem; display:block; overflow-x:auto; }
.ios-table th, .ios-table td{
  text-align:left; padding:.6rem .7rem; border-bottom:1px solid var(--ios-line); vertical-align:top;
}
.ios-table th{ color:var(--ios-muted); font-weight:600; font-size:.78rem; text-transform:uppercase; letter-spacing:.06em; }
.ios-table tr:last-child td{ border-bottom:none; }
.ios-steps, .ios-list{ margin:.4rem 0 0; padding-left:1.2rem; }
.ios-steps li, .ios-list li{ margin:.34rem 0; }
.ios-defs dt{ color:var(--ios-text); font-weight:650; margin:.85rem 0 .2rem; }
.ios-defs dd{ margin:0; color:var(--ios-muted); font-size:.92rem; line-height:1.6; }
.ios-code{
  font-family:var(--ios-mono); font-size:.8rem; line-height:1.55; color:#c9f2ff;
  background:#07090c; border:1px solid var(--ios-line); border-radius:12px;
  padding:.9rem 1rem; overflow-x:auto; margin:.6rem 0 0;
}
.ios-flag-inline{
  font-size:.7rem; text-transform:uppercase; letter-spacing:.1em; color:#ffd479;
  border:1px solid rgba(255,212,121,.35); border-radius:6px; padding:.05rem .35rem;
}
.ios-finding h2::before{
  content:""; display:inline-block; width:8px; height:8px; border-radius:2px; margin-right:.5rem;
  background:linear-gradient(135deg,var(--ios-blue),var(--ios-violet)); vertical-align:middle;
}
@media (max-width:640px){
  .ios-content{ padding:0 .8rem 3rem; }
  .ios-card{ padding:1.1rem 1rem; border-radius:16px; }
  .ios-table{ font-size:.84rem; }
}
@media (prefers-color-scheme: light){
  :root{ --ios-bg:#f2f5f9; --ios-card:rgba(255,255,255,.86); --ios-line:rgba(15,25,40,.12); --ios-text:#101722; --ios-muted:#5b6675; }
  .ios-body{ background:
    radial-gradient(1100px 520px at 12% -10%, rgba(10,132,255,.12), transparent 60%),
    radial-gradient(900px 500px at 88% 4%, rgba(139,92,246,.10), transparent 62%), var(--ios-bg); }
  .ios-code{ background:#0b0f14; color:#d7f4ff; }
}
"""


_SURF = _surface_page()
if _SURF:
    add("surface", "Kernel attack surface — the UserClient inventory", """Every UserClient class and service class counted out of the iOS 16.7.14 kernel, with the extraction method and the next filtering step.""", _SURF)

def main():
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / "ios.css").write_text(CSS, encoding="utf-8")
    for slug, doc in PAGES:
        d = OUT if not slug else OUT / slug
        d.mkdir(parents=True, exist_ok=True)
        (d / "index.html").write_text(doc, encoding="utf-8")
        print("wrote", (d / "index.html").relative_to(ROOT))


if __name__ == "__main__":
    main()
