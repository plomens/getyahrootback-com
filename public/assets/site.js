// GetYahRootBack — dependency-free interactivity: dock, accents, reveals, life.
(function () {
  "use strict";

  // live visit counter — reads the public aggregate from the worker
  (function () {
    var el = document.getElementById("visit-counter");
    if (!el) {
      var host = document.querySelector(".footer-in") || document.querySelector("footer");
      if (host) {
        el = document.createElement("div");
        el.className = "visit-counter";
        el.id = "visit-counter";
        el.title = "live site traffic";
        el.hidden = true;
        el.innerHTML = '<span class="visit-pip"></span><span class="visit-total" id="visit-total">—</span> views <span class="visit-sep">·</span> <span class="visit-today" id="visit-today">—</span> today';
        host.appendChild(el);
      }
    }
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
      /* dock stays visible; no auto-hide */
    });
  }
  top.addEventListener("click", function () {
    window.scrollTo({ top: 0, behavior: reduced ? "auto" : "smooth" });
  });
  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();
})();


/* ---- dock: simple dropdowns, mobile drawer ---- */
(function () {
  "use strict";
  var dock = document.getElementById("dock");
  if (!dock) return;
  var body = document.body;
  var railMQ = window.matchMedia("(min-width: 1000px)");

  /* ---- dropdowns ---- */
  var MENUS = [];
  dock.querySelectorAll('a[data-submenu]').forEach(function (parent) {
    var key = parent.getAttribute("data-submenu");
    var panel = document.getElementById("dock-" + key + "-sub");
    if (!panel) return;
    panel.hidden = true;
    parent.setAttribute("aria-expanded", "false");
    var menu = { key: key, parent: parent, panel: panel };
    MENUS.push(menu);

    function toggle() {
      var open = panel.hidden;
      MENUS.forEach(function (m) { if (m !== menu) { m.panel.hidden = true; m.parent.setAttribute("aria-expanded", "false"); } });
      panel.hidden = !open;
      parent.setAttribute("aria-expanded", open ? "true" : "false");
      dock.classList.toggle("sub-open", MENUS.some(function (m) { return !m.panel.hidden; }));
    }
    parent.addEventListener("click", function (e) { e.preventDefault(); toggle(); });
    parent.addEventListener("keydown", function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); toggle(); } });

    panel.addEventListener("click", function (e) {
      var link = e.target.closest ? e.target.closest("a") : null;
      if (!link) return;
      // close all dropdowns
      MENUS.forEach(function (m) { m.panel.hidden = true; m.parent.setAttribute("aria-expanded", "false"); });
      dock.classList.remove("sub-open");
    });
  });

  // click outside closes dropdowns
  document.addEventListener("click", function (e) {
    if (dock.contains(e.target)) return;
    MENUS.forEach(function (m) { m.panel.hidden = true; m.parent.setAttribute("aria-expanded", "false"); });
    dock.classList.remove("sub-open");
  });

  /* ---- rail brand, status foot and live counts ---- */
  (function railLife() {
    var brand = document.createElement("a");
    brand.className = "rail-brand";
    brand.href = "/";
    brand.innerHTML = '<span class="logo-prompt">$</span><span class="rb-name">unbolt<span class="caret">.</span><span class="logo-sub">inc</span></span>';
    dock.insertBefore(brand, dock.firstChild);

    var foot = document.createElement("div");
    foot.className = "rail-foot";
    foot.innerHTML = '<span class="live">live<span class="led led-g"></span></span>';
    dock.appendChild(foot);

    var promo = document.createElement("a");
    promo.className = "rail-promo";
    promo.href = "/crucible/";
    promo.innerHTML = '<span class="rail-promo-tag">In development</span><strong>Crucible</strong><span>Firmware workbench — read more →</span>';
    dock.insertBefore(promo, foot);

    function setBadge(key, n) {
      if (!n) return;
      var row = dock.querySelector('a[data-dock="' + key + '"]');
      if (!row || row.querySelector(".dock-count")) return;
      var b = document.createElement("span");
      b.className = "dock-count";
      b.textContent = String(n);
      row.appendChild(b);
    }
    fetch("/assets/devices-index.json", { credentials: "same-origin" })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) { if (Array.isArray(d)) setBadge("devices", d.length); })
      .catch(function () {});
    fetch("/assets/versions.json", { credentials: "same-origin" })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) {
        if (!d || !d.tools) return;
        var n = 0;
        Object.keys(d.tools).forEach(function (k) {
          ["apk", "deb", "exe", "zip"].forEach(function (a) { if (d.tools[k] && d.tools[k][a]) n++; });
        });
        setBadge("downloads", n);
      })
      .catch(function () {});
  })();

  /* ---- active state ---- */
  function markActive() {
    dock.querySelectorAll("a").forEach(function (a) {
      a.classList.remove("active");
      a.removeAttribute("aria-current");
    });
    var path = location.pathname;
    var activeKey = null;
    // simple route map
    var routes = {
      home: /^\/$/,
      devices: /^\/devices(\/|$)/,
      guides: /^\/(methods|root-payloads|root-tips|firmware|adb|troubleshoot|glossary|ios)(\/|$)/,
      downloads: /^\/(downloads|apks|programs|tools|edl)(\/|$)/,
      projects: /^\/(fold6|nethunter|rabbit-r1|stemcell|packs|journeys|status)(\/|$)/,
      crucible: /^\/crucible(\/|$)/,
      search: /^\/search(\/|$)/,
      research: /^\/(research|evidence|breakthroughs|cves|playground)(\/|$)/,
      community: /^\/community(\/|$)/,
      more: /^\/(credits|donate|corrections|about|security|privacy|terms|start|offline|unbolt)(\/|$)/
    };
    for (var key in routes) {
      if (routes[key].test(path)) { activeKey = key; break; }
    }
    if (activeKey) {
      var row = dock.querySelector('a[data-dock="' + activeKey + '"]');
      if (row) {
        row.classList.add("active");
        row.setAttribute("aria-current", "page");
      }
      // mark dropdown parent as trail if child is active
      MENUS.forEach(function (m) {
        var child = m.panel.querySelector('a[data-dock="' + activeKey + '"]');
        if (child) m.parent.classList.add("trail");
      });
    }
  }
  markActive();

  /* ---- mobile drawer ---- */
  var burger = document.createElement("button");
  burger.type = "button";
  burger.className = "dock-burger";
  burger.setAttribute("aria-label", "Open menu");
  burger.setAttribute("aria-controls", "dock");
  burger.setAttribute("aria-expanded", "false");
  burger.innerHTML = "<span></span><span></span><span></span>";
  var backdrop = document.createElement("div");
  backdrop.className = "dock-backdrop";
  body.appendChild(backdrop);
  body.appendChild(burger);

  function drawerIsOpen() { return body.classList.contains("nav-open"); }
  function openDrawer(open) {
    if (open === drawerIsOpen()) return;
    body.classList.toggle("nav-open", open);
    dock.classList.toggle("open", open);
    backdrop.classList.toggle("on", open);
    burger.setAttribute("aria-expanded", open ? "true" : "false");
    burger.setAttribute("aria-label", open ? "Close menu" : "Open menu");
    if (open) {
      /* CSS shows the drawer; no inline visibility needed. */
    } else {
      MENUS.forEach(function (m) { m.panel.hidden = true; m.parent.setAttribute("aria-expanded", "false"); });
      dock.classList.remove("sub-open");
    }
  }
  burger.addEventListener("click", function (e) { e.preventDefault(); openDrawer(!drawerIsOpen()); });
  backdrop.addEventListener("click", function () { openDrawer(false); });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape") openDrawer(false); });

  railMQ.addEventListener && railMQ.addEventListener("change", function () {
    if (railMQ.matches) openDrawer(false);
  });

  // close drawer on route change (link click). Submenu parents must not close the
  // drawer: they toggle their panel in place, otherwise their children (Android
  // apps, Desktop programs, Devices wiki, Root methods, ...) are unreachable on
  // phones — the parent tap closed the drawer before the submenu could open.
  dock.addEventListener("click", function (e) {
    var link = e.target.closest ? e.target.closest("a") : null;
    if (!link) return;
    if (link.hasAttribute("data-submenu")) return;
    if (!railMQ.matches) openDrawer(false);
  });
})();

/* Seamless navigation: prefetch internal links on hover; keep the rail scroll. */
(function () {
  "use strict";
  var done = Object.create(null);
  document.addEventListener("pointerover", function (e) {
    var a = e.target && e.target.closest ? e.target.closest('a[href^="/"]') : null;
    if (!a) return;
    var href = a.getAttribute("href");
    if (!href || href.charAt(0) !== "/" || href.indexOf("#") === 0 || done[href]) return;
    done[href] = true;
    var l = document.createElement("link");
    l.rel = "prefetch";
    l.href = href;
    document.head.appendChild(l);
  }, { passive: true });

  var dock = document.getElementById("dock");
  if (!dock) return;
  try {
    var saved = sessionStorage.getItem("railScroll");
    if (saved) dock.scrollTop = parseInt(saved, 10) || 0;
    dock.addEventListener("scroll", function () {
      sessionStorage.setItem("railScroll", String(dock.scrollTop));
    }, { passive: true });
  } catch (e) { /* storage can be blocked */ }
})();

/* Command palette (Ctrl/Cmd+K) + "continue where you left off". */
(function () {
  "use strict";
  var QUICK = [
    ["Devices", "/devices/"], ["Guides", "/methods/"], ["Downloads", "/downloads/"],
    ["Android apps", "/apks/"], ["Desktop programs", "/programs/"], ["Projects", "/fold6/"],
    ["Crucible", "/crucible/"], ["Research", "/research/"], ["CVEs", "/cves/"],
    ["Community", "/community/"], ["Search", "/search/"], ["EDL loaders", "/edl/"]
  ];
  var root = document.createElement("div");
  root.className = "cmd";
  root.hidden = true;
  root.innerHTML = '<div class="cmd-box" role="dialog" aria-modal="true" aria-label="Command palette">' +
    '<input id="cmd-input" type="search" placeholder="Jump to a page or search the site…" autocomplete="off">' +
    '<ul id="cmd-list"></ul><p class="cmd-hint">Enter to search · Esc to close</p></div>';
  document.body.appendChild(root);
  var input = root.querySelector("#cmd-input");
  var list = root.querySelector("#cmd-list");
  var items = [];
  function render(q) {
    var v = (q || "").toLowerCase().trim();
    items = QUICK.filter(function (x) { return !v || x[0].toLowerCase().indexOf(v) !== -1; });
    list.innerHTML = items.map(function (x) { return '<li><a href="' + x[1] + '">' + x[0] + "</a></li>"; }).join("") ||
      '<li class="cmd-more"><a href="/search/?q=' + encodeURIComponent(q || "") + '">Search for “' + (q || "") + '”</a></li>';
  }
  function open() { root.hidden = false; input.value = ""; render(""); input.focus(); }
  function close() { root.hidden = true; }
  document.addEventListener("keydown", function (e) {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); open(); }
    else if (e.key === "Escape" && !root.hidden) close();
  });
  root.addEventListener("click", function (e) { if (e.target === root) close(); });
  // Real search field in the top bar (the command palette stays available via Ctrl/Cmd+K).
  var search = document.createElement("input");
  search.type = "search";
  search.className = "topbar-search";
  search.placeholder = "Search the site…";
  search.setAttribute("aria-label", "Search the site");
  search.addEventListener("keydown", function (e) {
    if (e.key === "Enter") {
      var q = (search.value || "").trim();
      location.href = q ? "/search/?q=" + encodeURIComponent(q) : "/search/";
    }
  });
  var bar = document.querySelector(".topbar-in");
  if (bar) bar.appendChild(search);

  // Command palette is still reachable via Ctrl/Cmd+K (handler above); no button needed now that the search bar is present.
  input.addEventListener("input", function () { render(input.value); });
  input.addEventListener("keydown", function (e) {
    if (e.key === "Enter") {
      var href = items.length ? items[0][1] : "/search/?q=" + encodeURIComponent(input.value);
      location.href = href;
    }
  });

  // Continue where you left off (home page only).
  try {
    if (location.pathname !== "/") {
      localStorage.setItem("unbolt_last", JSON.stringify({ u: location.pathname, t: document.title.split(" — ")[0] }));
    } else {
      var last = JSON.parse(localStorage.getItem("unbolt_last") || "null");
      var main = document.querySelector("main .content");
      if (last && last.u && last.u !== "/" && main) {
        var a = document.createElement("a");
        a.className = "continue-link";
        a.href = last.u;
        a.innerHTML = "Continue where you left off: <strong>" + (last.t || last.u) + "</strong> →";
        main.insertBefore(a, main.firstChild);
      }
    }
  } catch (e) { /* storage can be blocked */ }
})();

/* Horizontally scrollable code blocks must be reachable by keyboard (WCAG 2.1.1). */
(function () {
  "use strict";
  function tag() {
    document.querySelectorAll("pre").forEach(function (p) {
      if (p.scrollWidth > p.clientWidth + 1 && !p.hasAttribute("tabindex")) p.setAttribute("tabindex", "0");
    });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", tag);
  else tag();
})();
