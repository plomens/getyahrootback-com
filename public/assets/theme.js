/* Unbolt site skins — a real palette per theme, not a tint.
 * Loaded synchronously in <head> so the attribute is set before first paint;
 * the picker UI is built on DOMContentLoaded. Stored per browser. */
(function () {
  "use strict";
  var KEY = "unbolt_skin";
  var SKINS = [
    { id: "system",   name: "System",   note: "follows your OS" },
    { id: "midnight", name: "Midnight", note: "deep navy" },
    { id: "orbit",    name: "Orbit",    note: "teal and cyan" },
    { id: "lava",     name: "Lava",     note: "warm and dark" },
    { id: "forest",   name: "Forest",   note: "deep green" },
    { id: "mono",     name: "Mono",     note: "no colour" },
    { id: "paper",    name: "Paper",    note: "warm light" }
  ];
  var root = document.documentElement;

  function read() {
    try { return localStorage.getItem(KEY) || "system"; } catch (e) { return "system"; }
  }
  function set(id) {
    if (id && id !== "system") root.setAttribute("data-skin", id);
    else root.removeAttribute("data-skin");
  }
  function save(id) {
    try { localStorage.setItem(KEY, id); } catch (e) {}
  }
  var chosen = read();
  if (SKINS.every(function (s) { return s.id !== chosen; })) chosen = "system";
  set(chosen);

  var lightLink = null;
  function syncScheme() {
    if (!lightLink) lightLink = document.querySelector('link[data-unbolt-light]');
    if (!lightLink) return;
    // Dark is the default for everyone (owner's call, 2026-11-15): the site is a
    // dark-themed site, and following the OS light preference turned half the
    // pages white for anyone whose system was in light mode. "System" now means
    // the dark palette, and paper stays available as an explicit choice.
    if (chosen === "paper") lightLink.media = "all";
    else lightLink.media = "not all";
  }
  syncScheme();

  var btn = null, pop = null, grid = null;

  function build() {
    var bar = document.querySelector(".topbar-in");
    if (!bar || bar.querySelector(".skin-btn")) return;

    btn = document.createElement("button");
    btn.type = "button";
    btn.className = "skin-btn";
    btn.setAttribute("aria-haspopup", "dialog");
    btn.setAttribute("aria-expanded", "false");
    btn.setAttribute("aria-label", "Choose a theme");
    btn.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 3a9 9 0 0 0 0 18c1.2 0 2-.9 2-2 0-.6-.2-1-.6-1.4-.4-.4-.6-.8-.6-1.4 0-1.1.9-2 2-2h1.4A4.8 4.8 0 0 0 21 9.4C21 5.9 16.9 3 12 3z"/><circle cx="7.5" cy="10" r="1"/><circle cx="10" cy="7" r="1"/><circle cx="14" cy="7.5" r="1"/></svg>';

    var pill = bar.querySelector(".streak-pill");
    if (pill) bar.insertBefore(btn, pill); else bar.appendChild(btn);

    pop = document.createElement("div");
    pop.className = "skin-pop";
    pop.setAttribute("role", "dialog");
    pop.setAttribute("aria-label", "Theme presets");
    pop.hidden = true;
    pop.innerHTML =
      '<div class="skin-head"><span class="skin-kicker">theme</span><b>Pick a palette</b></div>' +
      '<div class="skin-grid">' + SKINS.map(function (s) {
        return '<button class="skin-opt" type="button" data-pick="' + s.id + '" aria-pressed="false">' +
          '<span class="sw" data-sw="' + s.id + '" aria-hidden="true"></span>' +
          '<span class="skin-txt"><b>' + s.name + '</b><small>' + s.note + '</small></span>' +
          '<span class="skin-tick" aria-hidden="true">✓</span></button>';
      }).join("") + '</div>' +
      '<p class="skin-note">Saved in this browser. System follows your OS light/dark setting.</p>';
    document.body.appendChild(pop);

    function mark() {
      Array.prototype.forEach.call(pop.querySelectorAll("[data-pick]"), function (b) {
        b.setAttribute("aria-pressed", b.getAttribute("data-pick") === chosen ? "true" : "false");
      });
    }
    function open() {
      var r = btn.getBoundingClientRect();
      var w = Math.min(380, window.innerWidth - 24);
      var left = Math.min(Math.max(12, r.right - w), window.innerWidth - w - 12);
      pop.style.width = w + "px";
      pop.style.left = left + "px";
      pop.style.right = "auto";
      pop.style.top = (r.bottom + 8) + "px";
      pop.hidden = false;
      btn.setAttribute("aria-expanded", "true");
      mark();
      var first = pop.querySelector('[aria-pressed="true"]') || pop.querySelector("[data-pick]");
      if (first) first.focus();
    }
    function close() {
      pop.hidden = true;
      btn.setAttribute("aria-expanded", "false");
    }
    btn.addEventListener("click", function (e) {
      e.stopPropagation();
      if (pop.hidden) open(); else close();
    });
    pop.addEventListener("click", function (e) {
      var b = e.target.closest ? e.target.closest("[data-pick]") : null;
      if (!b) return;
      chosen = b.getAttribute("data-pick");
      set(chosen); save(chosen); syncScheme(); mark(); close(); btn.focus();
    });
    document.addEventListener("click", function (e) {
      if (!pop.hidden && !pop.contains(e.target) && e.target !== btn) close();
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && !pop.hidden) { close(); btn.focus(); }
    });
    window.addEventListener("resize", function () { if (!pop.hidden) close(); });
    window.addEventListener("scroll", function () { if (!pop.hidden) close(); }, { passive: true });
  }

  function buildWhenIdle() { (window.requestIdleCallback || function (f) { setTimeout(f, 200); })(build); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", buildWhenIdle);
  else buildWhenIdle();
})();
