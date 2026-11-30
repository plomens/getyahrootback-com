// GetYahRootBack — dependency-free interactivity: dock, accents, reveals, life.
(function () {
  "use strict";

  // live visit counter — reads the public aggregate from the worker
  (function () {
    var el = document.getElementById("visit-counter");
    if (!el) return;
    var total = document.getElementById("visit-total");
    var today = document.getElementById("visit-today");
    function fmt(n) {
      if (n >= 1000000) return (n / 1000000).toFixed(1).replace(/\.0$/, "") + "M";
      if (n >= 1000) return (n / 1000).toFixed(1).replace(/\.0$/, "") + "k";
      return String(n);
    }
    fetch("/__counter__", { method: "GET" })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) {
        // Only reveal the counter for real numbers: a blocked or failing
        // endpoint must never render dashes or "undefined".
        var hasTotal = d && isFinite(Number(d.total));
        var hasToday = d && isFinite(Number(d.today));
        if (!hasTotal) return;
        if (total) total.textContent = fmt(Number(d.total));
        if (today) today.textContent = hasToday ? fmt(Number(d.today)) : "0";
        el.hidden = false;
        el.classList.add("loaded");
      })
      .catch(function () { /* counter must never break the site */ });
  })();

  // copy-to-clipboard buttons on every code block
  var blocks = document.querySelectorAll("pre.codeblock");  blocks.forEach(function (pre) {
    var btn = document.createElement("button");
    btn.className = "copy-btn";
    btn.textContent = "copy";
    btn.type = "button";
    btn.setAttribute("aria-label", "copy code");
    pre.appendChild(btn);
    btn.addEventListener("click", function () {
      var code = pre.querySelector("code");
      var text = code ? code.textContent : "";
      var done = function () {
        btn.textContent = "copied";
        setTimeout(function () { btn.textContent = "copy"; }, 1600);
      };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(done, function () { fallback(); });
      } else {
        fallback();
      }
      function fallback() {
        var ta = document.createElement("textarea");
        ta.value = text;
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        try { document.execCommand("copy"); } catch (e) { /* noop */ }
        document.body.removeChild(ta);
        done();
      }
    });
  });
})();


/* in-page tab strip: keep the tab for the section you are reading highlighted
   (evidence page and any future page that uses .brand-tabs with #anchors) */
(function () {
  var groups = [];
  document.querySelectorAll('.brand-tabs').forEach(function (strip) {
    var items = [];
    strip.querySelectorAll('a[href*="#"]').forEach(function (a) {
      var id = (a.getAttribute('href') || '').split('#')[1];
      var sec = id ? document.getElementById(id) : null;
      if (sec) items.push({ a: a, sec: sec });
    });
    if (items.length > 1) groups.push({ strip: strip, items: items });
  });
  if (!groups.length) return;

  var scheduled = false;
  function topOf(el) { return el.getBoundingClientRect().top + window.scrollY; }

  function update() {
    scheduled = false;
    var y = window.scrollY + 230; /* sticky topbar + tab strip + anchor offset */
    groups.forEach(function (g) {
      var best = g.items[0];
      g.items.forEach(function (it) { if (topOf(it.sec) <= y) best = it; });
      /* at the very bottom the last sections can never cross the offset —
         pin the final tab so the strip does not lie about where you are */
      if (window.scrollY + window.innerHeight >= document.body.scrollHeight - 4) {
        best = g.items[g.items.length - 1];
      }
      g.items.forEach(function (it) { it.a.classList.toggle('active', it === best); });
      if (best && g.strip.scrollWidth > g.strip.clientWidth + 4) {
        var box = g.strip.getBoundingClientRect();
        var tab = best.a.getBoundingClientRect();
        if (tab.left < box.left || tab.right > box.right) {
          best.a.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' });
        }
      }
    });
  }
  function onScroll() { if (!scheduled) { scheduled = true; requestAnimationFrame(update); } }
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onScroll);
  update();
})();

// Global keyboard shortcut: Ctrl/Cmd+K or "/" jumps to the static search page.
(function () {
  "use strict";
  if (document.querySelector(".search-form")) return; // search.js owns this page
  document.addEventListener("keydown", function (e) {
    var tag = (document.activeElement && document.activeElement.tagName) || "";
    var typing = /^(INPUT|TEXTAREA|SELECT)$/.test(tag);
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
      e.preventDefault();
      location.href = "/search/";
    } else if (e.key === "/" && !typing) {
      e.preventDefault();
      location.href = "/search/";
    }
  });
})();

// Copy buttons for SHA-256 hashes on download cards.
(function () {
  "use strict";
  var hashes = document.querySelectorAll(".dl-meta code, .hash");
  hashes.forEach(function (code) {
    var text = (code.textContent || "").trim();
    if (!/^[a-f0-9]{64}$/i.test(text)) return;
    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = "hash-copy";
    btn.textContent = "copy";
    btn.setAttribute("aria-label", "copy SHA-256 hash");
    btn.addEventListener("click", function () {
      var done = function () {
        btn.textContent = "copied";
        setTimeout(function () { btn.textContent = "copy"; }, 1600);
      };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(done, function () {});
      }
    });
    code.insertAdjacentElement("afterend", btn);
  });
})();

// Mark the active nav item for screen readers.
(function () {
  "use strict";
  var active = document.querySelector(".nav a.active");
  if (active) active.setAttribute("aria-current", "page");
})();

// Make horizontally scrollable code blocks reachable from the keyboard.
(function () {
  "use strict";
  function markScrollable() {
    var n = 0;
    document.querySelectorAll("pre").forEach(function (pre) {
      if (pre.scrollWidth > pre.clientWidth + 1 && !pre.hasAttribute("tabindex")) {
        n++;
        pre.tabIndex = 0;
        pre.setAttribute("role", "region");
        pre.setAttribute("aria-label", "Scrollable code sample " + n);
      }
    });
  }
  markScrollable();
  window.addEventListener("load", markScrollable);
})();

// Install the offline shell (progressive enhancement; ignored if unsupported).
(function () {
  "use strict";
  if (!("serviceWorker" in navigator) || location.protocol !== "https:") return;
  window.addEventListener("load", function () {
    navigator.serviceWorker.register("/sw.js").catch(function () { /* offline shell is optional */ });
  });
})();

// Below-the-fold scroll reveal. Runs after load so it never competes with the
// hero paint or LCP. Only off-screen blocks are marked, so there is no flash;
// without IntersectionObserver (or with reduced motion) everything stays
// visible and the page behaves exactly as before.
(function () {
  "use strict";
  if (!("IntersectionObserver" in window)) return;

  var media = window.matchMedia("(prefers-reduced-motion: reduce)");
  if (media.matches) return;

  var selector = [
    "main .content section",
    "main .content .track-grid",
    "main .content .method-grid",
    "main .content .shot-grid",
    "main .content .compat-grid",
    "main .content .m-table-wrap",
    "main .content .doclist",
    "main .content .wiki-banner",
    "main .content .dl-card",
    "main .content details.gloss",
    "main .content .news-banner",
    "main .content .early-banner"
  ].join(",");

  function start() {
    if (media.matches) return;
    if (location.search.indexOf("noreveal") !== -1) return;

    var all = Array.prototype.slice.call(document.querySelectorAll(selector));
    if (!all.length) return;

    // Keep only the outermost matching nodes. This used to be an O(n²) scan
    // (every element tested against every other); closest() is O(depth) each,
    // which removed ~900 ms of blocking work on long pages.
    var targets = all.filter(function (el) {
      var parent = el.parentElement;
      return !(parent && parent.closest(selector));
    });

    var vh = window.innerHeight || document.documentElement.clientHeight;
    var pending = [];
    targets.forEach(function (el) {
      var top = el.getBoundingClientRect().top;
      // Leave anything already in (or near) the first viewport untouched.
      if (top < vh * 0.92) return;
      el.classList.add("reveal");
      pending.push(el);
    });
    if (!pending.length) return;

    // Short stagger for rows of download cards, capped at six so the last
    // card never waits more than 225 ms.
    pending.forEach(function (el) {
      if (!el.classList.contains("dl-card")) return;
      var n = 0;
      var prev = el.previousElementSibling;
      while (prev) {
        if (prev.classList && prev.classList.contains("dl-card")) n++;
        prev = prev.previousElementSibling;
      }
      if (n) el.style.setProperty("--reveal-delay", Math.min(n, 5) * 45 + "ms");
    });

    document.documentElement.classList.add("reveal-ready");

    function finishReveal(el) {
      el.classList.add("is-revealed");
      el.classList.remove("reveal");
      el.style.removeProperty("--reveal-delay");
    }

    function revealElement(el) {
      var delay = parseInt(el.style.getPropertyValue("--reveal-delay"), 10) || 0;
      var anim = null;
      if (typeof el.animate === "function") {
        try {
          anim = el.animate([
            { opacity: 0, transform: "translate3d(0, 16px, 0)" },
            { opacity: 1, transform: "translate3d(0, 0, 0)" }
          ], {
            duration: 560,
            delay: delay,
            easing: "cubic-bezier(0.22, 0.72, 0.25, 1)",
            fill: "both"
          });
        } catch (e) { anim = null; }
      }
      if (!anim) { finishReveal(el); return; }

      var done = false;
      function finish() {
        if (done) return;
        done = true;
        finishReveal(el);
        if (anim.playState !== "idle") {
          try { anim.cancel(); } catch (e) { /* noop */ }
        }
      }
      anim.onfinish = finish;
      anim.oncancel = finish;
    }

    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        io.unobserve(entry.target);
        revealElement(entry.target);
      });
    }, { rootMargin: "0px 0px -8% 0px", threshold: 0.01 });

    pending.forEach(function (el) { io.observe(el); });

    // Keyboard focus (or an in-page jump) should never land on a hidden block.
    document.addEventListener("focusin", function (e) {
      var el = e.target && e.target.closest ? e.target.closest(".reveal") : null;
      if (!el || !el.classList.contains("reveal")) return;
      if (el.getAnimations && el.getAnimations().length) return;
      el.style.removeProperty("--reveal-delay");
      io.unobserve(el);
      revealElement(el);
    });

    function revealAll() {
      document.documentElement.classList.remove("reveal-ready");
      pending.forEach(function (el) {
        if (!el.classList.contains("reveal")) return;
        if (el.getAnimations) {
          el.getAnimations().forEach(function (a) {
            try { a.cancel(); } catch (e) { /* noop */ }
          });
        }
        finishReveal(el);
      });
      io.disconnect();
    }

    if (media.addEventListener) media.addEventListener("change", function (e) {
      if (e.matches) revealAll();
    });
    else if (media.addListener) media.addListener(function (e) {
      if (e.matches) revealAll();
    });
  }

  // Scroll-in reveal is only needed once the reader scrolls. Starting it at
  // load put the whole measurement pass inside the load's blocking window.
  function scheduleReveal() {
    var done = false;
    function go() { if (done) return; done = true; start(); }
    addEventListener("scroll", go, { once: true, passive: true });
    addEventListener("pointerdown", go, { once: true });
    addEventListener("hashchange", go, { once: true });
    setTimeout(go, 4000);
  }
  if (document.readyState === "complete") scheduleReveal();
  else window.addEventListener("load", scheduleReveal, { once: true });
})();

/* ---- per-page themes ----
   Every route gets its own accent trio (primary / secondary / tertiary).
   The palette is static in <html data-theme> for first paint; this module
   keeps it correct on dynamic navigation and unknown paths. */
(function () {
  "use strict";
  var THEMES = {
    aurora:   ["cyan", "cyan-soft", "blue", "blue-soft", "green"],
    polyqon:  ["blue", "blue-soft", "cyan", "cyan-soft", "green"],
    manager:  ["lava", "lava-soft", "blue", "blue-soft", "green"],
    wiki:     ["blue", "blue-soft", "cyan", "cyan-soft", "green"],
    android:  ["green", "green-soft", "cyan", "cyan-soft", "blue"],
    hub:      ["cyan", "cyan-soft", "blue", "blue-soft", "green"],
    credits:  ["gold", "gold-soft", "lava", "lava-soft", "green"],
    search:   ["cyan", "cyan-soft", "blue", "blue-soft", "green"],
    donate:   ["green", "green-soft", "cyan", "cyan-soft", "blue"],
    research: ["cyan", "cyan-soft", "blue", "blue-soft", "green"],
    security: ["green", "green-soft", "cyan", "cyan-soft", "blue"],
    legal:    ["blue", "blue-soft", "cyan", "cyan-soft", "green"],
    orbit:    ["cyan", "cyan-soft", "green", "green-soft", "blue"],
    "home-app": ["blue", "blue-soft", "cyan", "cyan-soft", "green"],
    "404":    ["lava", "lava-soft", "gold", "gold-soft", "cyan"]
  };

  function themeFor(path) {
    if (path === "/" || /^\/index\.html$/.test(path)) return "aurora";
    if (/^\/tools\/polyqon\//.test(path)) return "polyqon";
    if (/^\/tools\/orbit\//.test(path)) return "orbit";
    if (/^\/tools\/unbolt-home\//.test(path)) return "home-app";
    if (/^\/tools\//.test(path)) return "polyqon";
    if (/^\/fold6\//.test(path)) return "manager";
    if (/^\/ios\//.test(path)) return "android";
    if (/^\/devices\//.test(path)) return "wiki";
    if (/^\/(methods|root-tips|status|root-payloads)\//.test(path)) return "manager";
    if (/^\/evidence\//.test(path)) return "android";
    if (/^\/(downloads|playground)\//.test(path)) return "polyqon";
    if (/^\/community\//.test(path)) return "hub";
    if (/^\/credits\//.test(path)) return "credits";
    if (/^\/search\//.test(path)) return "search";
    if (/^\/about\//.test(path)) return "manager";
    if (/^\/donate\//.test(path)) return "donate";
    if (/^\/research\//.test(path)) return "research";
    if (/^\/security\//.test(path)) return "security";
    if (/^\/(privacy|terms)\//.test(path)) return "legal";
    if (/^\/offline\//.test(path)) return "aurora";
    if (/^\/404/.test(path)) return "404";
    return null;
  }

  /* Section accents (2026-11-15): eighteen dock destinations used to inherit the
     route theme's accent, so most pages looked identical. If the page declares a
     section hue (html[data-section] in style.css), the accent is derived from it
     and mixed toward the page's own text colour, so contrast stays where the
     theme put it on both light and dark pages. Without a section hue the theme
     accent is left exactly as it was. */
  function applySectionAccent(root) {
    var hue = getComputedStyle(root).getPropertyValue("--section-hue").trim();
    if (!hue) return false;
    root.style.setProperty("--page-accent", "color-mix(in oklab, " + hue + " 55%, var(--text))");
    root.style.setProperty("--page-accent-soft", "color-mix(in oklab, " + hue + " 26%, transparent)");
    return true;
  }

  function applyTheme(name) {
    var t = THEMES[name];
    if (!t) return false;
    var root = document.documentElement;
    root.setAttribute("data-theme", name);
    root.setAttribute("data-accent", t[0]);
    root.style.setProperty("--page-accent", "var(--" + t[0] + ")");
    root.style.setProperty("--page-accent-soft", "var(--" + t[1] + ")");
    root.style.setProperty("--page-accent-2", "var(--" + t[2] + ")");
    root.style.setProperty("--page-accent-2-soft", "var(--" + t[3] + ")");
    root.style.setProperty("--page-accent-3", "var(--" + t[4] + ")");
    applySectionAccent(root);
    return true;
  }

  function apply() {
    if (applyTheme(themeFor(location.pathname))) return;
    // unknown route: fall back to the nav slot accent
    var ACCENTS = ["ice", "violet", "cyan", "gold", "green",
                   "ice", "violet", "cyan", "gold", "green"];
    var PATH = [/^\/$/, /^\/devices\//, /^\/methods\//, /^\/evidence\//, /^\/downloads\//,
               /^\/community\//, /^\/credits\//, /^\/search\//, /^\/about\//, /^\/donate\//];
    var links = document.querySelectorAll(".nav a");
    var i = -1;
    for (var k = 0; k < links.length; k++) {
      if (links[k].classList.contains("active")) { i = k; break; }
    }
    if (i < 0) {
      for (var p = 0; p < PATH.length; p++) {
        if (PATH[p].test(location.pathname)) { i = p; break; }
      }
    }
    if (i < 0) return;
    var a = ACCENTS[i] || "ice";
    var root = document.documentElement;
    root.setAttribute("data-accent", a);
    root.style.setProperty("--page-accent", "var(--" + a + ")");
    root.style.setProperty("--page-accent-soft", "var(--" + a + "-soft)");
    applySectionAccent(root);
  }
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", function () {
      (window.requestIdleCallback || function (f) { setTimeout(f, 1); })(apply);
    });
  } else { apply(); }
})();

/* ---- page chrome: scroll progress + back to top ---- */
(function () {
  "use strict";
  var reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var bar = document.createElement("div");
  bar.className = "scroll-progress";
  document.body.appendChild(bar);
  var top = document.createElement("button");
  top.type = "button";
  top.className = "back-top";
  top.setAttribute("aria-label", "Back to top");
  top.textContent = "↑";
  document.body.appendChild(top);
  var ticking = false;
  var lastY = window.scrollY;
  function onScroll() {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(function () {
      ticking = false;
      var h = document.documentElement;
      var max = h.scrollHeight - h.clientHeight;
      var p = max > 0 ? h.scrollTop / max : 0;
      bar.style.transform = "scaleX(" + (reduced ? 0 : p) + ")";
      top.classList.toggle("show", h.scrollTop > 600);
      var orb = document.querySelector(".hero-orb");
      if (orb && !reduced) { orb.style.translate = "0 " + Math.round(h.scrollTop * 0.14) + "px"; }
      var tbar = document.querySelector(".topbar");
      if (tbar) { tbar.classList.toggle("scrolled", h.scrollTop > 24); }
      if (!reduced) {
        var dock = document.getElementById("dock");
        if (dock) {
          if (h.scrollTop > lastY && h.scrollTop > 340) dock.classList.add("dock-hide");
          else dock.classList.remove("dock-hide");
          lastY = h.scrollTop;
        }
      }
    });
  }
  top.addEventListener("click", function () {
    window.scrollTo({ top: 0, behavior: reduced ? "auto" : "smooth" });
  });
  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();
})();

/* ---- side menu — grouped panel, one sliding pill, phone drawer ----
   The rail is one surface: brand, search, grouped rows, reference rows and a
   status foot. The highlight is a single fixed-size element moved with
   translate3d only; width/left/height are never animated. Counts are fetched
   from the site's own JSON so a new device or CVE updates the badge. */
(function () {
  "use strict";
  var dock = document.getElementById("dock");
  if (!dock) return;
  var body = document.body;
  var pill = dock.querySelector(".dock-pill");
  var reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  var railMQ = window.matchMedia("(min-width: 1000px)");
  function one(sel, root) { return (root || dock).querySelector(sel); }
  function all(sel, root) { return Array.prototype.slice.call((root || dock).querySelectorAll(sel)); }

  /* ---- one panel: brand, grouped rows, reference rows, foot ---- */
  /* Downloads is a header: its sections sit under it as tabs, never a popup. */
  (function () {
    [["dl", "dock-downloads-sub", "dock-dl-sub"], ["wiki", "dock-wiki-sub", null]].forEach(function (spec) {
      var row = one('a[data-dock="' + spec[0] + '"]');
      var panel = row ? document.getElementById(row.getAttribute("aria-controls") || "") : null;
      if (!panel) panel = document.getElementById(spec[1]) || (spec[2] ? document.getElementById(spec[2]) : null);
      if (!row || !panel) return;
      row.removeAttribute("data-submenu");
      row.removeAttribute("aria-haspopup");
      row.removeAttribute("aria-controls");
      var arrow = row.querySelector(".dock-arrow");
      if (arrow) arrow.parentNode.removeChild(arrow);
      panel.removeAttribute("hidden");
      panel.classList.add("dock-tabs");
      panel.setAttribute("role", "group");
    });
  })();

  /* Projects: one generated NetHunter row on every page, pointing at the
     real NetHunter Lite section on the Rabbit R1 page. */
  if (!one('a[data-dock="nethunter"]')) {
    var nh = document.createElement("a");
    nh.setAttribute("data-dock", "nethunter");
    nh.setAttribute("href", "/nethunter/");
    nh.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true">' +
      '<path d="M12 3 4.5 6v5.5c0 4.6 3.1 7.7 7.5 9 4.4-1.3 7.5-4.4 7.5-9V6z"/>' +
      '<path d="M8.5 10.5 11 13l4.5-4.5"/></svg>' +
      '<span class="dock-label">Nethunter</span>';
    var after = one('a[data-dock="rabbit"]') || one('a[data-dock="fold6"]');
    if (after && after.parentNode === dock) dock.insertBefore(nh, after.nextSibling);
    else dock.appendChild(nh);
  }

  /* Journeys: the long-build write-ups. Same generated-row trick as NetHunter so the
     entry appears on every page without touching the per-page markup. */
  if (!one('a[data-dock="journeys"]')) {
    var dj = document.createElement("a");
    dj.setAttribute("data-dock", "journeys");
    dj.setAttribute("href", "/journeys/");
    dj.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true">' +
      '<path d="M4 19c4-1 5.5-4 6-7s2-5 5-5h5"/>' +
      '<circle cx="19" cy="7" r="2"/><circle cx="5" cy="19" r="2"/></svg>' +
      '<span class="dock-label">Journeys</span>';
    var jafter = one('a[data-dock="nethunter"]') || one('a[data-dock="rabbit"]') || one('a[data-dock="fold6"]');
    if (jafter && jafter.parentNode === dock) dock.insertBefore(dj, jafter.nextSibling);
    else dock.appendChild(dj);
  }

  var GROUPS = [
    ["Overview", ["log"]],
    ["Wiki", ["wiki"]],
    ["Downloads", ["dl"]],
    ["Showcase", ["@cell"]],
    ["Projects", ["fold6", "rabbit", "nethunter", "journeys"]],
    ["Community", ["community", "credits", "wins"]],
    ["More", ["about", "donate"]]
  ];

  var brand = document.createElement("a");
  brand.className = "rail-brand";
  brand.href = "/";
  brand.innerHTML = '<span class="logo-prompt" aria-hidden="true">$</span>' +
    '<span class="rb-name">unbolt<span class="caret">.</span><span class="logo-sub">inc</span></span>' +
    '<span class="rail-vol">UNBOLT ONE</span>';
  dock.insertBefore(brand, pill ? pill.nextSibling : dock.firstChild);

  GROUPS.forEach(function (g) {
    var anchor = null;
    if (g[1][0] === "@cell") anchor = one(".dock-group") || one('a[data-dock="apk"]') || one('a[data-dock="programs"]') || one('a[data-dock="stemcell"]');
    else {
      for (var i = 0; i < g[1].length && !anchor; i++) {
        anchor = one('a[data-dock="' + g[1][i] + '"]');
      }
    }
    if (!anchor || !anchor.parentNode) return;
    var sec = document.createElement("div");
    sec.className = "dock-sec";
    sec.setAttribute("aria-hidden", "true");
    sec.textContent = g[0];
    dock.insertBefore(sec, anchor);
  });

  /* Reference rows live only in the panel; same list as before, now with a
     badge slot. `@` entries are counted from /assets/search-index.json. */
  var refSec = document.createElement("div");
  refSec.className = "dock-sec dock-ref-sec";
  refSec.setAttribute("aria-hidden", "true");
  refSec.textContent = "Reference";
  dock.appendChild(refSec);

  var REFS = [
    ["/start/", "Start here", "01"],
    ["/tools/", "Tools", "02"],
    ["/glossary/", "Glossary", "03"],
    ["/firmware/", "Firmware", "04"],
    ["/adb/", "ADB", "05"],
    ["/cves/", "CVEs", "06"],
    ["/troubleshoot/", "Troubleshoot", "07"]
  ];
  var refRows = [];
  REFS.forEach(function (r) {
    var a = document.createElement("a");
    a.className = "dock-ref";
    a.href = r[0];
    a.setAttribute("data-menu-key", "ref:" + r[1]);
    a.innerHTML = '<span class="ref-glyph" aria-hidden="true">' + r[2] + '</span><span class="dock-label">' + r[1] + '</span>';
    dock.appendChild(a);
    refRows.push(a);
  });

  var foot = document.createElement("div");
  foot.className = "rail-foot";
  foot.innerHTML = '<span class="rail-dot" aria-hidden="true"></span><span>system live</span>' +
    '<span class="rail-ver">UNBOLT ONE</span>';
  dock.appendChild(foot);

  var bar = document.querySelector(".topbar-in");
  if (bar && !bar.querySelector(".topbar-page")) {
    var title = document.createElement("span");
    title.className = "topbar-page";
    bar.insertBefore(title, bar.firstChild);
  }
  var pageName = document.querySelector(".topbar-page");
  if (pageName) {
    pageName.textContent = location.pathname === "/" ? "Home" :
      (document.title || "").split(" — ")[0].replace(/&amp;/g, "&").trim();
  }

  /* Top-level rows are the only pill destinations; submenu children keep the
     pill on their parent row and mark themselves with the accent instead. */
  var topRows = all(':scope > a[data-dock]').concat(refRows);
  topRows.forEach(function (row, i) {
    row.setAttribute("data-menu-key", row.getAttribute("data-menu-key") || "row:" + (row.getAttribute("data-dock") || i));
    row.style.setProperty("--menu-i", String(Math.min(i, 10)));
  });
  all(":scope > a[data-dock]").forEach(function (row) {
    if (!row.querySelector(".dock-label")) return;
  });

  /* ---- count / badge slot: devices, downloads, CVEs ---- */
  function badge(row, n, noun) {
    if (!row || !n) return;
    var b = document.createElement("span");
    b.className = "dock-count";
    b.textContent = String(n);
    b.setAttribute("aria-hidden", "true");
    row.appendChild(b);
    var label = (row.querySelector(".dock-label") || row).textContent.replace(/\s+/g, " ").trim();
    // Accessible name = the visible text (Lighthouse label-content-name
    // mismatch); the count is exposed as a description instead.
    row.removeAttribute("aria-label");
    row.setAttribute("aria-description", n + " " + noun);
    row.title = n + " " + noun;
  }
  function num(v) { return typeof v === "number" && isFinite(v) && v > 0 ? v : 0; }
  var wikiRow = one('a[data-dock="wiki"]');
  var dlRow = one('a[data-dock="dl"]');
  var cveRow = null;
  refRows.forEach(function (r) { if (r.getAttribute("href") === "/cves/") cveRow = r; });

  fetch("/assets/devices-index.json", { credentials: "same-origin" })
    .then(function (r) { return r.ok ? r.json() : null; })
    .then(function (d) { if (Array.isArray(d)) badge(wikiRow, num(d.length), "devices"); })
    .catch(function () {});

  fetch("/assets/versions.json", { credentials: "same-origin" })
    .then(function (r) { return r.ok ? r.json() : null; })
    .then(function (d) {
      if (!d || !d.tools) return;
      var n = 0;
      Object.keys(d.tools).forEach(function (k) {
        ["apk", "deb", "exe", "zip"].forEach(function (a) { if (d.tools[k] && d.tools[k][a]) n++; });
      });
      badge(dlRow, num(n), "files");
    })
    .catch(function () {});

  fetch("/assets/search-index.json", { credentials: "same-origin" })
    .then(function (r) { return r.ok ? r.json() : null; })
    .then(function (d) {
      if (!Array.isArray(d)) return;
      badge(cveRow, num(d.filter(function (e) { return e && e.c === "cves"; }).length), "CVEs");
    })
    .catch(function () {});

  /* ---- route -> row ---- */
  var ROUTES = {
    log: /^\/$/,
    wiki: /^\/devices(\/|$)/,
    root: /^\/(methods|root-tips|status|root-payloads)(\/|$)/,
    android: /^\/(evidence|research|playground)(\/|$)/,
    ios: /^\/ios(\/|$)/,
    dl: /^\/(downloads|tools)(\/|$)/,
    community: /^\/community(\/|$)/,
    credits: /^\/credits(\/|$)/,
    search: /^\/search(\/|$)/,
    rabbit: /^\/rabbit-r1(\/|$)/,
    fold6: /^\/fold6(\/|$)/,
    unbolt: /^\/(apks|programs|stemcell)(\/|$)/,
    apk: /^\/apks(\/|$)/,
    programs: /^\/programs(\/|$)/,
    stemcell: /^\/stemcell(\/|$)/,
    wins: /^\/breakthroughs(\/|$)/,
    /* 2026-11-22: /edl/ (and its sub-pages) and /corrections/ had no row at all,
       so the rail showed nothing selected on them. They belong to the same
       download/evidence group as their neighbours. */
    /* There is no dedicated rail row for these, so they light their closest
       neighbour instead of leaving the rail blank (2026-11-22). */
    edl: /^\/edl(\/|$)/,
    corrections: /^\/(corrections)(\/|$)/,
    about: /^\/(about|security|privacy|terms)(\/|$)/,
    donate: /^\/donate(\/|$)/
  };
  var SUBROUTES = {
    "wiki-home": /^\/devices(\/|$)/,
    root: /^\/(methods|root-tips|status|root-payloads)(\/|$)/,
    android: /^\/(evidence|research|playground)(\/|$)/,
    ios: /^\/ios(\/|$)/,
    unbolt: /^\/(apks|programs|stemcell)(\/|$)/,
    apk: /^\/apks(\/|$)/,
    programs: /^\/programs(\/|$)/,
    stemcell: /^\/stemcell(\/|$)/,
    rabbit: /^\/rabbit-r1(\/|$)/,
    fold6: /^\/fold6(\/|$)/
  };
  var REFROUTES = REFS.map(function (r) {
    return [r[0], new RegExp("^" + r[0].replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))];
  });

  var currentRow = null;   /* top-level row that owns the pill */
  var currentLink = null;  /* exact active link (may be a submenu child) */

  var KEY_ALIAS = { edl: "dl", corrections: "about" };
  function rowForKey(key) {
    key = KEY_ALIAS[key] || key;
    var row = one(':scope > a[data-dock="' + key + '"]');
    if (row) return { row: row, link: row };
    /* Rows inside an injected group cell (Programs -> APKs / Programs / stemcell)
       are real rows too; without this they never lit up (2026-11-22). */
    var grouped = one('.dock-group a[data-dock="' + key + '"]');
    if (grouped) return { row: grouped, link: grouped };
    /* the route may live inside a submenu (Rooting, Android, iOS, …) */
    var child = one('.dock-sub a[data-dock="' + key + '"]');
    if (!child) return null;
    var panel = child.closest(".dock-sub");
    var owner = panel ? dock.querySelector('a[data-submenu][aria-controls="' + panel.id + '"]') : null;
    return { row: owner, link: child };
  }
  function findActive() {
    var path = location.pathname;
    for (var key in ROUTES) {
      if (!ROUTES.hasOwnProperty(key)) continue;
      if (!ROUTES[key].test(path)) continue;
      var hit = rowForKey(key);
      if (hit) return hit;
    }
    for (var j = 0; j < REFROUTES.length; j++) {
      if (REFROUTES[j][1].test(path)) return { row: refRows[j], link: refRows[j] };
    }
    return { row: null, link: null };
  }

  function markActive() {
    all("a", dock).forEach(function (a) {
      a.classList.remove("active");
      a.classList.remove("trail");
      a.removeAttribute("aria-current");
    });
    var found = findActive();
    currentRow = found.row; currentLink = found.link;
    if (currentLink) {
      currentLink.classList.add("active");
      currentLink.setAttribute("aria-current", "page");
      var parent = currentLink.closest("a[data-submenu]");
      if (parent) parent.classList.add("trail");
      /* a submenu child is active: its parent row owns the pill */
      if (currentLink !== currentRow) {
        var owner = currentLink.closest(".dock-sub");
        if (owner) {
          var ownerRow = dock.querySelector('a[data-submenu][aria-controls="' + owner.id + '"]');
          if (ownerRow) { ownerRow.classList.add("trail"); currentRow = ownerRow; }
        }
      }
    }
    topRows.forEach(function (row) { row.classList.toggle("is-current", row === currentRow); });
    place();
    /* the active row can sit below the rail's fold (/cves/, /troubleshoot/):
       bring it into view once, without ever moving a page-scrolled row. */
    if (railMQ.matches && currentRow) {
      var top = currentRow.offsetTop;
      var bottom = top + currentRow.offsetHeight;
      if (top < dock.scrollTop || bottom > dock.scrollTop + dock.clientHeight) {
        dock.scrollTop = Math.max(0, top - 96);
      }
    }
  }

  /* ---- the pill: one transform, never width/left ---- */
  var placedKey = null, placedY = null;
  function place(row, force) {
    if (!pill) return;
    var target = row || hoverRow || currentRow;
    if (!target || !target.offsetParent) { pill.style.opacity = "0"; return; }
    /* offsetTop is measured against the panel's padding edge and ignores the
       hover lift, so the pill never chases a row mid-transition. */
    var y = target.offsetTop;
    var key = target.getAttribute("data-menu-key");
    if (!force && key === placedKey && y === placedY) return;
    placedKey = key; placedY = y;
    pill.style.transform = "translate3d(0," + y + "px,0)";
    pill.style.opacity = "1";
  }
  function replace(force) {
    requestAnimationFrame(function () { place(undefined, force); });
  }

  /* ---- pointer: the pill glides to the row under the pointer, then back ---- */
  var hoverRow = null;
  function rowFrom(el) {
    while (el && el !== dock) {
      if (el.matches && el.matches('a[data-dock], .dock-ref')) return el;
      el = el.parentNode;
    }
    return null;
  }
  function topFrom(row) {
    if (!row) return null;
    if (row.classList.contains("dock-ref")) return row;
    var parent = row.closest("a[data-submenu]");
    if (parent && !parent.parentNode.matches("#dock")) return parent;
    var sub = row.closest(".dock-sub");
    if (sub) {
      var owner = dock.querySelector('a[data-submenu][aria-controls="' + sub.id + '"]');
      if (owner) return owner;
    }
    return row.parentNode === dock ? row : null;
  }
  dock.addEventListener("pointerover", function (e) {
    if (e.pointerType === "touch") return;
    var row = topFrom(rowFrom(e.target));
    if (!row) return;
    hoverRow = row;
    row.style.willChange = "transform, opacity";
    place(row);
  });
  dock.addEventListener("pointerout", function (e) {
    var row = topFrom(rowFrom(e.target));
    if (!row) return;
    if (!row.contains(e.relatedTarget)) row.style.willChange = "";
    if (!dock.contains(e.relatedTarget)) { hoverRow = null; place(); }
  });
  dock.addEventListener("pointerleave", function () { hoverRow = null; place(); });
  dock.addEventListener("transitionend", function (e) {
    if (e.target && e.target.style && e.target.style.willChange) e.target.style.willChange = "";
  }, true);
  dock.addEventListener("focusin", function (e) {
    var row = topFrom(rowFrom(e.target));
    if (row) place(row);
  });
  dock.addEventListener("blur", function () { place(); }, true);

  // One measurement per frame: scroll fires far faster than the dock needs
  // redrawing, and the old handler forced a layout on every event.
  var placeQueued = false;
  function schedulePlace(force) {
    if (placeQueued) return;
    placeQueued = true;
    requestAnimationFrame(function () { placeQueued = false; place(undefined, force); });
  }
  window.addEventListener("scroll", function () { schedulePlace(true); }, { passive: true });
  dock.addEventListener("scroll", function () { schedulePlace(true); }, { passive: true });
  window.addEventListener("resize", function () { schedulePlace(true); });

  /* ---- submenus: one row plus its panel, expanding in flow ---- */
  var MENUS = [];
  all('a[data-submenu]').forEach(function (parent) {
    var key = parent.getAttribute("data-submenu");
    var panel = document.getElementById("dock-" + key + "-sub");
    if (!panel) return;
    parent.setAttribute("role", "button");
    parent.setAttribute("aria-expanded", "false");
    var menu = { key: key, parent: parent, panel: panel, byHover: false };
    MENUS.push(menu);
    parent.addEventListener("click", function (e) {
      e.preventDefault();
      if (menu.byHover && !panel.hidden) { menu.byHover = false; return; }
      menuOpen(menu, panel.hidden);
    });
    parent.addEventListener("keydown", function (e) {
      if (e.key === " " || e.key === "Spacebar") { e.preventDefault(); menuOpen(menu, panel.hidden); }
    });
    var closeTimer = 0;
    function cancelClose() { if (closeTimer) { clearTimeout(closeTimer); closeTimer = 0; } }
    function laterClose() {
      cancelClose();
      closeTimer = setTimeout(function () { menuOpen(menu, false); }, 220);
    }
    parent.addEventListener("pointerenter", function (e) {
      if (e.pointerType === "touch" || !railMQ.matches) return;
      cancelClose();
      if (panel.hidden) { menu.byHover = true; menuOpen(menu, true); }
    });
    parent.addEventListener("pointerleave", function (e) {
      if (e.pointerType === "touch" || !railMQ.matches) return;
      if (!panel.hidden) laterClose();
    });
    panel.addEventListener("pointerenter", function (e) { if (e.pointerType !== "touch") cancelClose(); });
    panel.addEventListener("pointerleave", function (e) {
      if (e.pointerType !== "touch" && railMQ.matches) laterClose();
    });
    panel.addEventListener("click", function (e) {
      var link = e.target.closest ? e.target.closest("a") : null;
      if (!link) return;
      menuOpen(menu, false);
      openDrawer(false);
    });
  });

  function menuOpen(menu, open) {
    if (open) MENUS.forEach(function (other) { if (other !== menu) menuOpen(other, false); });
    if (open && menu.panel.previousElementSibling !== menu.parent) {
      menu.parent.insertAdjacentElement("afterend", menu.panel);
    }
    if (!open) menu.byHover = false;
    menu.panel.hidden = !open;
    menu.parent.setAttribute("aria-expanded", open ? "true" : "false");
    dock.classList.toggle("sub-open", MENUS.some(function (m) { return !m.panel.hidden; }));
    if (open) {
      var row = topFrom(menu.parent);
      if (row) place(row);
    }
    replace(true);
  }

  function subMark() {
    MENUS.forEach(function (menu) {
      var links = all("a[data-dock]", menu.panel);
      var any = false;
      links.forEach(function (a) {
        var re = SUBROUTES[a.getAttribute("data-dock")];
        var on = !!(re && re.test(location.pathname));
        a.classList.toggle("active", on);
        if (on) any = true;
      });
      menu.parent.classList.toggle("trail", any);
      if (any && railMQ.matches) menuOpen(menu, true);
    });
  }

  /* ---- phone drawer: same panel, focus trapped, Esc/tap/route closes ---- */
  var burger = document.createElement("button");
  burger.type = "button";
  burger.className = "dock-burger";
  burger.setAttribute("aria-label", "Open menu");
  burger.setAttribute("aria-controls", "dock");
  burger.setAttribute("aria-expanded", "false");
  burger.innerHTML = '<span></span><span></span><span></span>';
  var backdrop = document.createElement("div");
  backdrop.className = "dock-backdrop";
  body.appendChild(backdrop);
  body.appendChild(burger);

  var lastFocus = null, visTimer = 0;
  function drawerIsOpen() { return body.classList.contains("nav-open"); }
  /* The closed drawer must leave the tab order immediately after it has slid
     away; the CSS visibility delay is not reliable across engines. */
  function applyVisibility(open) {
    if (visTimer) { clearTimeout(visTimer); visTimer = 0; }
    if (railMQ.matches) { dock.style.visibility = ""; return; }
    if (open) { dock.style.visibility = "visible"; return; }
    visTimer = setTimeout(function () {
      if (!drawerIsOpen() && !railMQ.matches) dock.style.visibility = "hidden";
    }, 220);
  }
  function focusables() {
    return all('a[href], button:not([disabled])', dock).filter(function (el) {
      return el.offsetParent !== null && !el.closest("[hidden]");
    });
  }
  function openDrawer(open) {
    if (open === drawerIsOpen()) return;
    if (open) lastFocus = document.activeElement;
    body.classList.toggle("nav-open", open);
    dock.classList.toggle("open", open);
    backdrop.classList.toggle("on", open);
    burger.setAttribute("aria-expanded", open ? "true" : "false");
    burger.setAttribute("aria-label", open ? "Close menu" : "Open menu");
    applyVisibility(open);
    if (open) {
      requestAnimationFrame(function () {
        var f = dock.querySelector('[aria-current="page"]') || focusables()[0];
        if (f) f.focus({ preventScroll: true });
      });
    } else {
      MENUS.forEach(function (m) { menuOpen(m, false); });
      hoverRow = null;
      if (lastFocus && typeof lastFocus.focus === "function") lastFocus.focus({ preventScroll: true });
      lastFocus = null;
      replace(true);
    }
  }
  burger.addEventListener("click", function (e) {
    e.preventDefault();
    openDrawer(!drawerIsOpen());
  });
  backdrop.addEventListener("click", function () { openDrawer(false); });
  dock.addEventListener("click", function (e) {
    if (!drawerIsOpen()) return;
    var a = e.target.closest ? e.target.closest("a[data-dock]") : null;
    if (!a || a.hasAttribute("data-submenu")) return;
    openDrawer(false);
  });
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape") {
      if (drawerIsOpen()) { openDrawer(false); return; }
      MENUS.forEach(function (m) {
        if (!m.panel.hidden) { menuOpen(m, false); m.parent.focus(); }
      });
      return;
    }
    if (e.key !== "Tab" || !drawerIsOpen()) return;
    var f = focusables();
    if (!f.length) return;
    var first = f[0], last = f[f.length - 1];
    if (e.shiftKey && (document.activeElement === first || document.activeElement === burger)) {
      e.preventDefault(); last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault(); first.focus();
    }
  });
  window.addEventListener("popstate", function () { openDrawer(false); });
  window.addEventListener("hashchange", function () { openDrawer(false); });
  if (window.navigation && window.navigation.addEventListener) {
    window.navigation.addEventListener("navigate", function () { openDrawer(false); });
  }
  document.addEventListener("click", function (e) {
    MENUS.forEach(function (m) {
      if (m.panel.hidden) return;
      if (!dock.contains(e.target) && !m.panel.contains(e.target)) menuOpen(m, false);
    });
  });
  railMQ.addEventListener && railMQ.addEventListener("change", function () {
    if (railMQ.matches) openDrawer(false);
    applyVisibility(false);
    replace(true);
  });

  /* Same-document route changes (a dock row that points at a hash on this
     page) go through a view transition when the browser supports it. */
  dock.addEventListener("click", function (e) {
    var a = e.target.closest ? e.target.closest("a[href]") : null;
    if (!a || a.hasAttribute("data-submenu")) return;
    var url = new URL(a.href, location.href);
    if (url.pathname !== location.pathname || !url.hash) return;
    if (!document.startViewTransition || reduced.matches) return;
    e.preventDefault();
    document.startViewTransition(function () { location.hash = url.hash; });
  });

  /* ---- boot ---- */
  dock.classList.add("rail-ready");
  subMark();
  markActive();
  replace(true);
  requestAnimationFrame(function () { place(undefined, true); });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { place(undefined, true); });
})();

/* ---- life: hero word stagger + terminal line reveal ---- */
(function () {
  "use strict";
  var reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // 1) hero headline word-pop — wraps words but keeps the original spacing
  var h1 = document.querySelector(".hero-copy h1") || document.querySelector(".content h1");
  if (h1 && !reduced) {
    function wrapText(node, start) {
      var parts = node.textContent.split(/(\s+)/);
      var frag = document.createDocumentFragment();
      var idx = start;
      parts.forEach(function (part) {
        if (!part) return;
        if (/^\s+$/.test(part)) { frag.appendChild(document.createTextNode(part)); return; }
        var s = document.createElement("span");
        s.className = "hw";
        s.style.setProperty("--i", idx++);
        s.textContent = part;
        frag.appendChild(s);
      });
      node.parentNode.replaceChild(frag, node);
      return idx;
    }
    var idx = 0;
    Array.prototype.slice.call(h1.childNodes).forEach(function (n) {
      if (n.nodeType === 3) {
        if (n.textContent.trim()) idx = wrapText(n, idx);
      } else if (n.nodeType === 1) {
        var s = document.createElement("span");
        s.className = "hw";
        s.style.setProperty("--i", idx++);
        s.appendChild(n.cloneNode(true));
        n.parentNode.replaceChild(s, n);
      }
    });
  }

  // 2) terminal status log line-by-line reveal + lava cursor
  var term = document.querySelector(".term-body .term-out");
  if (term) {
    var lines = term.innerHTML.split("<br>");
    var out = "";
    lines.forEach(function (l, i) {
      out += '<span class="term-line">' + l + "</span>";
    });
    term.innerHTML = out + '<span class="term-cursor" aria-hidden="true"></span>';
    var els = term.querySelectorAll(".term-line");
    if (reduced) {
      els.forEach(function (el) { el.classList.add("on"); });
    } else {
      els.forEach(function (el, i) {
        setTimeout(function () { el.classList.add("on"); }, 500 + i * 380);
      });
    }
  }
})();

/* ---- navigation: auto "on this page" chips + scrollspy ---- */
(function () {
  "use strict";
  var content = document.querySelector(".content");
  if (!content) return;                          // home hero and app shells keep their own flow
  if (content.querySelector(".hero-in")) return; // never crowd the front page hero
  var hasOwnNav = !!document.querySelector(".toc") ||
                  !!content.querySelector(".brand-tabs, .eco-nav");

  function slug(text, used) {
    var base = text.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "section";
    var id = base, n = 2;
    while (used[id] || document.getElementById(id)) id = base + "-" + n++;
    used[id] = true;
    return id;
  }

  function spy(links, heads) {
    if (!("IntersectionObserver" in window) || !links.length) return;
    var map = {};
    links.forEach(function (a) {
      var id = (a.getAttribute("href") || "").split("#")[1];
      if (id) map[id] = a;
    });
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (!e.isIntersecting) return;
        links.forEach(function (a) { a.classList.remove("on"); });
        if (map[e.target.id]) map[e.target.id].classList.add("on");
      });
    }, { rootMargin: "-18% 0px -70% 0px", threshold: 0 });
    heads.forEach(function (h) { if (map[h.id]) io.observe(h); });
    if (links[0]) links[0].classList.add("on");
  }

  // existing side TOC (device pages) gets the same live highlight
  var toc = document.querySelector(".toc");
  if (toc) {
    var tocLinks = Array.prototype.slice.call(toc.querySelectorAll('a[href*="#"]'));
    var tocHeads = tocLinks.map(function (a) {
      var id = a.getAttribute("href").split("#")[1];
      return id ? document.getElementById(id) : null;
    }).filter(Boolean);
    spy(tocLinks, tocHeads);
  }

  if (hasOwnNav) return;

  /* A page that hand-writes its own contents strip keeps it: give it the same
     live highlight and never generate a second row of chips. */
  var ownJump = content.querySelector(".page-jump");
  if (ownJump) {
    var jumpLinks = Array.prototype.slice.call(ownJump.querySelectorAll('a[href*="#"]'));
    var jumpHeads = jumpLinks.map(function (a) {
      var id = a.getAttribute("href").split("#")[1];
      return id ? document.getElementById(id) : null;
    }).filter(Boolean);
    spy(jumpLinks, jumpHeads);
    return;
  }

  var heads = Array.prototype.filter.call(content.querySelectorAll("h2"), function (h) {
    if (!h.textContent.trim()) return false;
    return h.classList.contains("sec-title") || !!h.id;
  });
  if (heads.length < 3) return;

  var used = {};
  var nav = document.createElement("nav");
  nav.className = "page-jump";
  nav.setAttribute("aria-label", "On this page");
  heads.forEach(function (h) {
    if (!h.id) h.id = slug(h.textContent.trim(), used);
    var a = document.createElement("a");
    a.href = "#" + h.id;
    a.textContent = h.textContent.trim().replace(/\s+/g, " ");
    nav.appendChild(a);
  });

  var h1 = content.querySelector("h1");
  if (!h1) return;
  var anchor = h1;
  var next = h1.nextElementSibling;
  if (next && (next.tagName === "P" || next.classList.contains("muted"))) anchor = next;
  if (next && next.matches && next.matches("section.dl-hero")) anchor = next;
  anchor.parentNode.insertBefore(nav, anchor.nextSibling);

  spy(Array.prototype.slice.call(nav.querySelectorAll("a")), heads);
})();

/* ---- alive cards: one delegated, rAF-throttled sheen ---- */
(function () {
  "use strict";
  if (window.matchMedia("(pointer: coarse)").matches) return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  var SEL = ".hero-copy, .track, .method-card, .dl-card, .start-card, .pi-card, .doclink, .toc, details.gloss";
  var pending = null, frame = 0;
  function paint() {
    frame = 0;
    if (!pending) return;
    var card = pending.card, r = card.getBoundingClientRect();
    if (!r.width || !r.height) return;
    card.style.setProperty("--mx", (((pending.x - r.left) / r.width) * 100).toFixed(1) + "%");
    card.style.setProperty("--my", (((pending.y - r.top) / r.height) * 100).toFixed(1) + "%");
  }
  document.addEventListener("pointermove", function (e) {
    var card = e.target && e.target.closest ? e.target.closest(SEL) : null;
    if (!card) { pending = null; return; }
    pending = { card: card, x: e.clientX, y: e.clientY };
    if (!frame) frame = requestAnimationFrame(paint);
  }, { passive: true });
})();

/* ---- hero terminal: a small tilt towards the pointer ---- */
(function () {
  "use strict";
  if (!window.matchMedia || window.matchMedia("(pointer: coarse)").matches) return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  var term = document.querySelector(".term-glow");
  if (!term) return;
  var hero = term.closest(".hero") || term.parentElement;
  var frame = 0, rx = 0, ry = 0;
  hero.addEventListener("pointermove", function (e) {
    var r = term.getBoundingClientRect();
    if (!r.width || !r.height) return;
    ry = ((e.clientX - r.left) / r.width - 0.5) * 5;
    rx = -((e.clientY - r.top) / r.height - 0.5) * 4;
    if (!frame) frame = requestAnimationFrame(function () {
      frame = 0;
      term.style.setProperty("--tx", rx.toFixed(2) + "deg");
      term.style.setProperty("--ty", ry.toFixed(2) + "deg");
    });
  }, { passive: true });
  hero.addEventListener("pointerleave", function () {
    term.style.setProperty("--tx", "0deg");
    term.style.setProperty("--ty", "0deg");
  });
})();

/* ---- keyboard skip link ---- */
(function () {
  "use strict";
  var main = document.querySelector("main");
  if (!main) return;
  if (!main.id) main.id = "main";
  main.tabIndex = -1;
  var existing = document.querySelector(".skip-link");
  if (existing) {
    if (!existing.closest(".skip-nav")) {
      var wrap = document.createElement("nav");
      wrap.className = "skip-nav";
      wrap.setAttribute("aria-label", "Skip navigation");
      existing.parentNode.insertBefore(wrap, existing);
      wrap.appendChild(existing);
    }
    return;
  }
  var a = document.createElement("a");
  a.className = "skip-link";
  a.href = "#" + main.id;
  a.textContent = "Skip to content";
  var nav = document.createElement("nav");
  nav.className = "skip-nav";
  nav.setAttribute("aria-label", "Skip navigation");
  nav.appendChild(a);
  document.body.insertBefore(nav, document.body.firstChild);
})();


/* ---- plain content tables: rounded, scrollable shell ---- */
(function () {
  "use strict";
  var tables = document.querySelectorAll(".content table:not(.m-table)");
  Array.prototype.forEach.call(tables, function (table) {
    var parent = table.parentElement;
    if (parent && parent.classList.contains("table-scroll")) return;
    var wrap = document.createElement("div");
    wrap.className = "table-scroll";
    table.parentNode.insertBefore(wrap, table);
    wrap.appendChild(table);
  });
})();

/* Legend: lighting up every Unbolt-first marker on the page */
(function () {
  var key = document.querySelector("button.badge-legend-key");
  if (!key) return;
  function on() { document.body.classList.add("highlight-firsts"); }
  function off() { document.body.classList.remove("highlight-firsts"); }
  key.addEventListener("pointerenter", on);
  key.addEventListener("pointerleave", off);
  key.addEventListener("focus", on);
  key.addEventListener("blur", off);
  key.addEventListener("click", function () {
    if (document.body.classList.contains("highlight-firsts")) off(); else on();
  });
})();

/* Per-loader download counts.
   The Worker counts every /downloads/ request for an artifact (.bin/.elf/.apk/...)
   in a Durable Object and exposes the totals at /__downloads__. Fill any
   [data-dl] span on the page with its number; leave the placeholder if the
   request fails, so the page never shows a wrong zero. */
(function () {
  var els = document.querySelectorAll("[data-dl]");
  if (!els.length || typeof fetch !== "function") return;
  var fill = function () {
    fetch("/__downloads__", { headers: { accept: "application/json" }, cache: "no-store" })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) {
        if (!d || !d.files) return;
        for (var i = 0; i < els.length; i++) {
          var n = d.files[els[i].getAttribute("data-dl")];
          // the endpoint answered, so a missing entry really is zero
          els[i].textContent = (typeof n === "number" ? n : 0).toLocaleString("en-AU");
        }
      })
      .catch(function () {});
  };
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", fill, { once: true });
  } else {
    fill();
  }
})();

/* Total downloads since launch, at the top of /downloads/.
   The Worker's Durable Object already totals every artifact request, so this is
   the same number the per-loader counters come from. Days are counted from the
   date in data-since, so the line stays true without an edit. */
(function () {
  var totalEl = document.querySelector("[data-dl-total]");
  var daysEl = document.querySelector("[data-dl-days]");
  if (!totalEl || !daysEl || typeof fetch !== "function") return;
  var since = document.getElementById("download-tally");
  var start = since && since.getAttribute("data-since");
  if (start) {
    var d0 = new Date(start + "T00:00:00Z").getTime();
    var days = Math.max(1, Math.floor((Date.now() - d0) / 86400000) + 1);
    daysEl.textContent = days.toLocaleString("en-AU");
  }
  fetch("/__downloads__", { headers: { accept: "application/json" }, cache: "no-store" })
    .then(function (r) { return r.ok ? r.json() : null; })
    .then(function (d) {
      if (d && typeof d.total === "number") totalEl.textContent = d.total.toLocaleString("en-AU");
    })
    .catch(function () {});
})();

/* Filter for the EDL loader table on /downloads/.
   Rows carry model, device, key and container text, so a plain substring match
   covers the queries people actually type: a model code, a family ("Fold 5"),
   or a key ("ROOT 118"). Groups whose rows all disappear are hidden too, and
   the status line says how many of the total are showing. */
(function () {
  var input = document.getElementById("loader-filter");
  if (!input) return;
  var status = document.getElementById("loader-filter-status");
  var tables = [].slice.call(document.querySelectorAll('table.m-table[aria-label$="loaders"]'));
  if (!tables.length) return;

  var rows = [];
  tables.forEach(function (t) {
    [].slice.call(t.querySelectorAll("tbody tr")).forEach(function (tr) {
      rows.push({ tr: tr, text: tr.innerText.toLowerCase().replace(/\s+/g, " ") });
    });
  });
  var total = rows.length;

  var apply = function () {
    var q = input.value.trim().toLowerCase();
    var shown = 0;
    rows.forEach(function (r) {
      var hit = !q || r.text.indexOf(q) !== -1;
      r.tr.hidden = !hit;
      if (hit) shown++;
    });
    /* hide a group heading and its table when nothing in it matches */
    tables.forEach(function (t) {
      var any = [].slice.call(t.querySelectorAll("tbody tr")).some(function (tr) { return !tr.hidden; });
      var wrap = t.closest(".m-table-wrap");
      if (wrap) wrap.hidden = !any;
      var head = wrap && wrap.previousElementSibling;
      while (head && !head.classList.contains("dl-group")) head = head.previousElementSibling;
      if (head) head.hidden = !any;
    });
    if (status) {
      status.textContent = !q
        ? "Showing all " + total + " loaders."
        : shown
          ? "Showing " + shown + " of " + total + " loaders for \u201c" + input.value.trim() + "\u201d."
          : "No loader matches \u201c" + input.value.trim() + "\u201d. Ask for it: loaders@getyahrootback.com";
    }
  };

  input.addEventListener("input", apply);
  input.addEventListener("search", apply);
  document.addEventListener("keydown", function (e) {
    if (e.key === "/" && document.activeElement !== input && !/input|textarea/i.test(document.activeElement.tagName)) {
      e.preventDefault();
      input.focus();
    }
  });
  apply();
})();

/* ---- UX pass 2026-11-27: section rail, collapsible reference, device badges,
       "/" search shortcut, related tools, manifest changelog.  All additions
       are progressive: if the element is absent, nothing is built. ---- */
(function () {
  "use strict";
  var wide = window.matchMedia("(min-width: 1100px)");

  /* 1. Sticky in-page section rail on long pages. */
  (function () {
    function buildRail() {
      if (!wide.matches || document.querySelector(".ux-sectionrail")) return;
    var heads = [].slice.call(document.querySelectorAll(".content h2[id]")).filter(function (h) {
      return !h.hasAttribute("aria-hidden") && h.textContent.trim();
    });
    if (heads.length < 4) return;
    var rail = document.createElement("nav");
    rail.className = "ux-sectionrail";
    rail.setAttribute("aria-label", "On this page");
    rail.innerHTML = '<span class="ux-rail-title">On this page</span>' + heads.map(function (h, i) {
      return '<a href="#' + encodeURIComponent(h.id) + '" data-i="' + i + '">' + h.textContent.trim() + '</a>';
    }).join("");
    document.body.appendChild(rail);
    document.body.classList.add("ux-has-rail");
    var links = [].slice.call(rail.querySelectorAll("a"));
    if ("IntersectionObserver" in window) {
      var io = new IntersectionObserver(function (entries) {
        entries.forEach(function (e) {
          if (!e.isIntersecting) return;
          links.forEach(function (a) { a.classList.toggle("active", a.dataset.i === String(heads.indexOf(e.target))); });
        });
      }, { rootMargin: "-15% 0px -75% 0px" });
      heads.forEach(function (h) { io.observe(h); });
    }
    }
    buildRail();
    wide.addEventListener && wide.addEventListener("change", buildRail);
  })();

  /* 2. Reference group collapses, so Projects and the rest stay in view. */
  (function () {
    var dock = document.getElementById("dock");
    var sec = dock && dock.querySelector(".dock-ref-sec");
    if (!sec) return;
    var active = !!dock.querySelector(".dock-ref[aria-current]");
    function set(open) {
      dock.classList.toggle("ux-ref-collapsed", !open);
      sec.setAttribute("aria-expanded", open ? "true" : "false");
      sec.title = open ? "Collapse reference links" : "Expand reference links";
    }
    sec.setAttribute("role", "button");
    sec.setAttribute("tabindex", "0");
    sec.setAttribute("aria-expanded", active ? "true" : "false");
    set(active);
    sec.addEventListener("click", function () { set(dock.classList.contains("ux-ref-collapsed")); });
    sec.addEventListener("keydown", function (e) {
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); set(dock.classList.contains("ux-ref-collapsed")); }
    });
    dock.addEventListener("click", function (e) {
      var r = e.target.closest ? e.target.closest(".dock-ref") : null;
      if (r && dock.classList.contains("ux-ref-collapsed")) set(true);
    });
  })();

  /* 5 + 7. Device detail pages: truthful freshness badge and related tools. */
  (function () {
    var m = location.pathname.match(/^\/devices\/([^/]+)\/?$/);
    if (!m) return;
    var slug = decodeURIComponent(m[1]);
    var h1 = document.querySelector(".content h1");
    fetch("/assets/devices-index.json").then(function (r) { return r.ok ? r.json() : null; })
      .then(function (data) {
        var d = data && data.filter(function (x) { return x.slug === slug; })[0];
        if (!d) return;
        if (h1) {
          var b = document.createElement("span");
          var ok = d.fresh === "ok";
          b.className = "ux-fresh " + (ok ? "ok" : "unknown");
          b.textContent = ok ? "recently checked" : "not recently verified";
          if (d.last_verified) b.title = "Last verified " + d.last_verified;
          h1.appendChild(b);
        }
        var box = document.createElement("aside");
        box.className = "ux-related";
        box.innerHTML = '<h2>Related tools</h2><div class="ux-related-links">' +
          '<a href="/downloads/">Downloads →</a>' +
          '<a href="/programs/">Desktop programs →</a>' +
          '<a href="/edl/">EDL catalogue →</a></div>';
        var anchor = document.querySelector(".content .crumb") || h1;
        if (anchor && anchor.parentNode) anchor.parentNode.insertBefore(box, anchor.nextSibling);
      }).catch(function () {});
  })();

  /* 6. "/" focuses search without stealing typing. */
  document.addEventListener("keydown", function (e) {
    if (e.key !== "/" || e.ctrlKey || e.metaKey || e.altKey) return;
    var el = document.activeElement;
    if (el && (el.matches("input, textarea, select") || el.isContentEditable)) return;
    var input = document.querySelector('input[type="search"], input[name="q"], #q');
    if (input) { e.preventDefault(); input.focus(); return; }
    e.preventDefault();
    location.href = "/search/?focus=1";
  });

  /* 8. Home release banner gets a manifest-fed changelog strip. */
  (function () {
    if (location.pathname !== "/") return;
    var host = document.querySelector(".release-banner") || document.querySelector(".content");
    if (!host) return;
    fetch("/assets/versions.json").then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) {
        if (!d || !d.tools) return;
        var items = Object.keys(d.tools).slice(0, 3).map(function (k) {
          var tool = d.tools[k];
          return "<li><b>" + k.replace(/-/g, " ") + " " + (tool.version || "") + "</b> — " +
            ((tool.whatsNew && tool.whatsNew[0]) || tool.notes || "").replace(/<[^>]+>/g, "") + "</li>";
        }).join("");
        var strip = document.createElement("div");
        strip.className = "ux-changelog";
        strip.innerHTML = '<span>From the manifest · ' + (d.updated || "") + '</span><ul>' + items + '</ul>';
        host.appendChild(strip);
      }).catch(function () {});
  })();
})();

