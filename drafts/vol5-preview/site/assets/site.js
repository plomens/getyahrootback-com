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
        if (!d) return;
        if (total) total.textContent = fmt(d.total);
        if (today) today.textContent = fmt(d.today);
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

    var all = Array.prototype.slice.call(document.querySelectorAll(selector));
    if (!all.length) return;

    var targets = all.filter(function (el) {
      for (var i = 0; i < all.length; i++) {
        if (all[i] !== el && all[i].contains(el)) return false;
      }
      return true;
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

  if (document.readyState === "complete") start();
  else window.addEventListener("load", start, { once: true });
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
  }
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", apply);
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

/* ---- Hub-style dock: sliding pill, per-tab accent, active state ---- */
(function () {
  "use strict";
  var dock = document.getElementById("dock");
  if (!dock) return;
  var pill = dock.querySelector(".dock-pill");
  var tabs = dock.querySelectorAll("a[data-dock]");
  var nav = document.querySelectorAll(".nav a");

  /* ---- desktop rail: same links, grouped like the Qt apps ---- */
  var railMQ = window.matchMedia("(min-width: 1000px)");
  function railMode() { return railMQ.matches; }
  function buildRail() {
    if (!dock.querySelector(".rail-brand")) {
      var brand = document.createElement("a");
      brand.className = "rail-brand";
      brand.href = "/";
      brand.innerHTML = '<span class="logo-prompt" aria-hidden="true">$</span>' +
        '<span class="rb-name">unbolt<span class="caret">.</span><span class="logo-sub">inc</span></span>' +
        '<span class="rail-vol">VOL.5</span>';
      dock.insertBefore(brand, pill ? pill.nextSibling : dock.firstChild);

      [["log", "Overview"], ["wiki", "Library"], ["community", "Community"]].forEach(function (g) {
        var link = dock.querySelector('a[data-dock="' + g[0] + '"]');
        if (!link) return;
        var sec = document.createElement("div");
        sec.className = "dock-sec";
        sec.textContent = g[1];
        dock.insertBefore(sec, link);
      });

      var refSec = document.createElement("div");
      refSec.className = "dock-sec dock-ref-sec";
      refSec.textContent = "Reference";
      dock.appendChild(refSec);
      [["/start/", "Start here", "→"], ["/tools/", "Tools", "▦"], ["/glossary/", "Glossary", "◈"],
       ["/firmware/", "Firmware", "▤"], ["/adb/", "ADB", "⌘"], ["/cves/", "CVEs", "☣"],
       ["/troubleshoot/", "Troubleshoot", "⚑"]].forEach(function (r) {
        var a = document.createElement("a");
        a.className = "dock-ref";
        a.href = r[0];
        a.innerHTML = '<span class="ref-glyph" aria-hidden="true">' + r[2] + '</span><span>' + r[1] + '</span>';
        if (location.pathname.indexOf(r[0]) === 0) a.classList.add("active");
        dock.appendChild(a);
      });

      var foot = document.createElement("div");
      foot.className = "rail-foot";
      foot.innerHTML = '<span class="rail-dot" aria-hidden="true"></span><span>system live</span>' +
        '<span class="rail-ver">VOL.5</span>';
      dock.appendChild(foot);
    }
    var bar = document.querySelector(".topbar-in");
    if (bar && !bar.querySelector(".topbar-page")) {
      var t = document.createElement("span");
      t.className = "topbar-page";
      bar.insertBefore(t, bar.firstChild);
    }
    var railEls = dock.querySelectorAll(".rail-brand, .dock-sec, a[data-dock], .rail-foot");
    for (var ri = 0; ri < railEls.length; ri++) railEls[ri].style.setProperty("--rail-i", ri);
    var el = document.querySelector(".topbar-page");
    if (el) {
      var name = location.pathname === "/" ? "Home" :
        (document.title || "").split(" — ")[0].replace(/&amp;/g, "&").trim();
      el.textContent = name;
    }
  }
  buildRail();
  var idx = -1;
  for (var i = 0; i < Math.min(nav.length, tabs.length); i++) {
    if (nav[i].classList.contains("active")) { idx = i; break; }
  }
  if (idx < 0) {
    var PATH = [
      /^\/$/,
      /^\/devices(\/|$)/,
      /^\/(methods|root-tips|status|root-payloads)(\/|$)/,
      /^\/(evidence|research|playground)(\/|$)/,
      /^\/(downloads|tools)(\/|$)/,
      /^\/community(\/|$)/,
      /^\/credits(\/|$)/,
      /^\/search(\/|$)/,
      /^\/(about|security|privacy|terms)(\/|$)/,
      /^\/donate(\/|$)/
    ];
    for (var p = 0; p < PATH.length; p++) {
      if (PATH[p].test(location.pathname)) { idx = p; break; }
    }
    if (idx < 0 && /^\/offline/.test(location.pathname)) idx = 0;
  }

  function place() {
    if (idx < 0) { if (pill) pill.style.opacity = "0"; return; }
    var t = tabs[idx];
    var acc = getComputedStyle(t).getPropertyValue("--tab-accent").trim() || "var(--page-accent)";
    var cs = getComputedStyle(dock);
    if (railMode()) {
      var dr = dock.getBoundingClientRect();
      var tr = t.getBoundingClientRect();
      var y = tr.top - dr.top;
      pill.style.width = "auto";
      pill.style.height = tr.height + "px";
      pill.style.transform = "translateY(" + Math.max(0, y) + "px)";
    } else {
      var dockRect = dock.getBoundingClientRect();
      var cell = t.getBoundingClientRect();
      var padL = parseFloat(cs.paddingLeft) || 6;
      var x = cell.left - dockRect.left - padL;
      pill.style.height = "";
      pill.style.width = cell.width + "px";
      pill.style.transform = "translateX(" + x + "px)";
    }
    pill.style.background = "color-mix(in oklab, " + acc + " 14%, transparent)";
    pill.style.borderColor = "color-mix(in oklab, " + acc + " 62%, transparent)";
    pill.style.boxShadow = "0 0 18px color-mix(in oklab, " + acc + " 18%, transparent)";
    pill.style.opacity = "1";
    dock.style.setProperty("--dock-accent", acc);

    for (var j = 0; j < tabs.length; j++) {
      var on = j === idx;
      tabs[j].classList.toggle("active", on);
      if (on) tabs[j].setAttribute("aria-current", "page");
      else tabs[j].removeAttribute("aria-current");
    }
  }

  function ready() {
    place();
    requestAnimationFrame(place);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(place);
  }
  ready();
  window.addEventListener("resize", place);
  if (railMQ.addEventListener) railMQ.addEventListener("change", place);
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
