/* Unbolt achievements — client-side only, no account, no network.
 *
 * Tracks visits (days, streak, pages, tool/research/device pages, time of day)
 * and awards badges. State lives in localStorage under a random visitor id, so
 * it never leaves this browser.
 *
 * UI: a progress ring in the header, a proper panel with filters and per-badge
 * progress, and unlock toasts that can open the panel. Keyboard and
 * reduced-motion aware. Every style lives in /assets/achievements.css so the
 * CSP never needs 'unsafe-inline'.
 */
(function () {
  "use strict";

  var KEY = "unbolt_visitor.v1";
  var TOOL_PATHS = ["/tools/unbolt-home/", "/tools/unbolt-hub/", "/tools/polyqon/",
                    "/tools/orbit/", "/tools/rootforge/", "/tools/unbolt-manager/"];

  /* Self-inject the stylesheet. style-src is 'self', so a linked sheet is fine;
     an inline <style> would be blocked by the CSP. */
  if (!document.querySelector("link[data-unbolt-ach]")) {
    var css = document.createElement("link");
    css.rel = "stylesheet";
    css.href = "/assets/achievements.css?v=5";
    css.setAttribute("data-unbolt-ach", "1");
    (document.head || document.documentElement).appendChild(css);
  }

  /* ------------------------------------------------------------ state */
  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function stamp(d) {
    d = d || new Date();
    return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
  }
  function load() {
    try { var raw = localStorage.getItem(KEY); if (raw) return JSON.parse(raw); } catch (e) {}
    return null;
  }
  function save(s) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) {} }
  function fresh() {
    return { id: "v" + Math.random().toString(36).slice(2, 10) + Date.now().toString(36),
             created: Date.now(), days: [], pages: [], badges: [], when: {},
             night: false, early: false, loads: 0, seen: 0 };
  }

  var state = load() || fresh();
  var today = stamp();
  var now = new Date();
  var hour = now.getHours();

  if (state.days.indexOf(today) === -1) state.days.push(today);
  state.loads = (state.loads || 0) + 1;
  if (!state.when) state.when = {};
  if (typeof state.seen !== "number") state.seen = 0;
  if (hour >= 0 && hour < 5) state.night = true;
  if (hour >= 5 && hour < 9) state.early = true;
  var path = location.pathname;
  if (state.pages.indexOf(path) === -1) state.pages.push(path);

  function distinctDays() { return state.days.length; }
  function currentStreak() {
    var seen = {}, unique = state.days.slice().sort().reverse().filter(function (d) {
      if (seen[d]) return false; seen[d] = 1; return true;
    });
    var map = {};
    unique.forEach(function (d) { map[d] = 1; });
    var cursor = new Date();
    var streak = 0;
    if (!map[stamp(cursor)]) cursor.setDate(cursor.getDate() - 1);
    while (map[stamp(cursor)]) { streak++; cursor.setDate(cursor.getDate() - 1); }
    return streak;
  }
  function countMatching(prefix) {
    var n = 0;
    state.pages.forEach(function (p) { if (p.indexOf(prefix) === 0) n++; });
    return n;
  }
  function toolPages() {
    var n = 0;
    state.pages.forEach(function (p) { if (TOOL_PATHS.indexOf(p) > -1) n++; });
    return n;
  }

  /* ------------------------------------------------------- achievements */
  /* target/progress drive the locked-state bars; check() is the award rule. */
  var DEFS = [
    { id: "first_visit", icon: "⚡", cat: "streak", name: "First contact",
      desc: "Your first visit to the lab.", target: 1,
      progress: function () { return Math.min(distinctDays(), 1); },
      check: function () { return distinctDays() >= 1; } },
    { id: "second_day", icon: "↻", cat: "streak", name: "Second pass",
      desc: "Came back on another day.", target: 2,
      progress: function () { return distinctDays(); },
      check: function () { return distinctDays() >= 2; } },
    { id: "week_streak", icon: "🔥", cat: "streak", name: "Seven straight",
      desc: "Seven days in a row.", target: 7,
      progress: function () { return currentStreak(); },
      check: function () { return currentStreak() >= 7; } },
    { id: "fortnight", icon: "🌙", cat: "streak", name: "Two weeks deep",
      desc: "Fourteen days in a row.", target: 14,
      progress: function () { return currentStreak(); },
      check: function () { return currentStreak() >= 14; } },
    { id: "month_streak", icon: "👑", cat: "streak", name: "Thirty days",
      desc: "A month without missing a day.", target: 30,
      progress: function () { return currentStreak(); },
      check: function () { return currentStreak() >= 30; } },

    { id: "explorer", icon: "🧭", cat: "explore", name: "Explorer",
      desc: "Five different pages.", target: 5,
      progress: function () { return state.pages.length; },
      check: function () { return state.pages.length >= 5; } },
    { id: "curator", icon: "🗺️", cat: "explore", name: "Cartographer",
      desc: "Twenty-five different pages.", target: 25,
      progress: function () { return state.pages.length; },
      check: function () { return state.pages.length >= 25; } },
    { id: "collector", icon: "📦", cat: "explore", name: "Toolbox",
      desc: "Three different tool pages.", target: 3,
      progress: function () { return toolPages(); },
      check: function () { return toolPages() >= 3; } },
    { id: "researcher", icon: "🔬", cat: "explore", name: "Deep research",
      desc: "Three research pages.", target: 3,
      progress: function () { return countMatching("/research/"); },
      check: function () { return countMatching("/research/") >= 3; } },
    { id: "wiki_walker", icon: "📱", cat: "explore", name: "Device hunter",
      desc: "Five device pages.", target: 5,
      progress: function () { return countMatching("/devices/"); },
      check: function () { return countMatching("/devices/") >= 5; } },
    { id: "downloader", icon: "📥", cat: "explore", name: "Payload run",
      desc: "Open the downloads page.", target: 1,
      progress: function () { return state.pages.indexOf("/downloads/") > -1 ? 1 : 0; },
      check: function () { return state.pages.indexOf("/downloads/") > -1; } },
    { id: "methods", icon: "🔓", cat: "explore", name: "Method reader",
      desc: "Open the rooting methods page.", target: 1,
      progress: function () { return state.pages.indexOf("/methods/") > -1 ? 1 : 0; },
      check: function () { return state.pages.indexOf("/methods/") > -1; } },

    { id: "night_owl", icon: "🦉", cat: "hours", name: "Night shift",
      desc: "Here between midnight and 4am.", target: 1,
      progress: function () { return state.night ? 1 : 0; },
      check: function () { return !!state.night; } },
    { id: "early_bird", icon: "🌅", cat: "hours", name: "Early bird",
      desc: "Here between 5am and 9am.", target: 1,
      progress: function () { return state.early ? 1 : 0; },
      check: function () { return !!state.early; } },

    { id: "loyal", icon: "💛", cat: "ritual", name: "Regular",
      desc: "Ten visits.", target: 10,
      progress: function () { return state.loads || 0; },
      check: function () { return (state.loads || 0) >= 10; } }
  ];
  var COMPLETIONIST = { id: "completionist", icon: "🏆", cat: "ritual", name: "Completionist",
    desc: "Every other badge earned.", target: DEFS.length,
    progress: function () { return earnedOthers(); },
    check: function () { return earnedOthers() >= DEFS.length; } };
  function earnedOthers() {
    var n = 0;
    DEFS.forEach(function (d) { if (state.badges.indexOf(d.id) > -1) n++; });
    return n;
  }

  var newly = [];
  DEFS.forEach(function (def) {
    if (state.badges.indexOf(def.id) > -1) return;
    var got = false;
    try { got = def.check(); } catch (e) {}
    if (got) { state.badges.push(def.id); state.when[def.id] = today; newly.push(def); }
  });
  if (newly.length === 0 && earnedOthers() >= DEFS.length &&
      state.badges.indexOf("completionist") === -1) {
    state.badges.push("completionist");
    state.when["completionist"] = today;
    newly.push(COMPLETIONIST);
  }
  save(state);

  var ALL = DEFS.concat([COMPLETIONIST]);
  var TOTAL = ALL.length;
  var earned = state.badges.length;
  var unseen = Math.max(0, earned - state.seen);

  var reduced = !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);

  /* --------------------------------------------------------------- toast */
  var toastHost = null;
  function toasts() {
    if (toastHost && document.body.contains(toastHost)) return toastHost;
    toastHost = document.createElement("div");
    toastHost.className = "ach-toasts";
    document.body.appendChild(toastHost);
    return toastHost;
  }
  function toast(def, done) {
    var el = document.createElement("div");
    el.className = "ach-toast";
    el.setAttribute("role", "status");
    el.setAttribute("tabindex", "0");
    el.innerHTML =
      '<span class="ach-toast-ico">' + def.icon + '</span>' +
      '<span class="ach-toast-txt"><b>Achievement unlocked</b><i>' + def.name + '</i>' +
      '<small>' + def.desc + '</small></span>' +
      '<button class="ach-toast-x" type="button" aria-label="Dismiss">×</button>' +
      '<span class="ach-toast-bar"></span>';
    toasts().appendChild(el);
    requestAnimationFrame(function () { el.classList.add("show"); });
    var finished = false;
    var timer = setTimeout(dismiss, 5200);
    function dismiss() {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      el.classList.remove("show");
      setTimeout(function () { el.remove(); if (done) done(); }, reduced ? 0 : 380);
    }
    el.querySelector(".ach-toast-x").addEventListener("click", function (e) { e.stopPropagation(); dismiss(); });
    el.addEventListener("click", function () { dismiss(); openPanel(); });
    el.addEventListener("keydown", function (e) {
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); dismiss(); openPanel(); }
    });
  }
  var narrow = window.matchMedia && window.matchMedia("(max-width: 560px)").matches;
  if (narrow) {
    /* phones: show them one after another, never stacked over the page */
    var q = 0;
    (function nextToast() {
      if (q >= newly.length) return;
      toast(newly[q++], nextToast);
    })();
  } else {
    newly.forEach(function (def, i) {
      setTimeout(function () { toast(def); }, reduced ? 0 : i * 650);
    });
  }

  /* ----------------------------------------------------------- pill */
  var pill = null;
  function pillMarkup() {
    var s = currentStreak();
    var ratio = TOTAL ? earned / TOTAL : 0;
    var C = 2 * Math.PI * 10;
    return '<span class="streak-ring" aria-hidden="true">' +
      '<svg viewBox="0 0 26 26"><circle class="ring-bg" cx="13" cy="13" r="10"></circle>' +
      '<circle class="ring-fill" cx="13" cy="13" r="10" stroke-dasharray="' + C.toFixed(2) + '" ' +
      'stroke-dashoffset="' + (C * (1 - ratio)).toFixed(2) + '"></circle></svg></span>' +
      '<span class="streak-fire" aria-hidden="true"></span>' +
      '<span class="streak-n">' + s + '</span>' +
      '<span class="streak-w">day' + (s === 1 ? "" : "s") + ' in a row</span>' +
      (unseen ? '<span class="streak-new" aria-hidden="true"></span>' : '') +
      '<span class="sr-only"> — ' + earned + ' of ' + TOTAL + ' unlocked' +
      (unseen ? ', ' + unseen + ' new' : '') + '. Open the achievements panel.</span>';
  }
  function pillLabel() {
    var s = currentStreak();
    return "Achievements — " + s + " day" + (s === 1 ? "" : "s") + " in a row, " +
      earned + " of " + TOTAL + " unlocked" + (unseen ? ", " + unseen + " new" : "") +
      ". Open the achievements panel";
  }
  function mountPill() {
    var bar = document.querySelector(".topbar-in");
    if (!bar) return;
    if (pill && bar.contains(pill)) return;
    pill = bar.querySelector(".streak-pill");
    if (!pill) {
      pill = document.createElement("button");
      pill.className = "streak-pill";
      pill.type = "button";
      pill.setAttribute("aria-haspopup", "dialog");
      pill.setAttribute("aria-expanded", "false");
      pill.addEventListener("click", openPanel);
      bar.appendChild(pill);
    }
    pill.innerHTML = pillMarkup();
    pill.title = pillLabel();
  }
  function mountWhenIdle() { (window.requestIdleCallback || function (f) { setTimeout(f, 200); })(mountPill); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mountWhenIdle);
  else mountWhenIdle();

  /* ----------------------------------------------------------- panel */
  var modal = null, lastFocus = null, activeTab = "all";
  function el(tag, cls, html) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (html != null) n.innerHTML = html;
    return n;
  }
  function fmtDate(iso) {
    if (!iso) return "";
    var p = iso.split("-");
    var d = new Date(+p[0], +p[1] - 1, +p[2]);
    return d.toLocaleDateString(undefined, { day: "numeric", month: "short" });
  }
  function weekDays() {
    var labels = ["M", "T", "W", "T", "F", "S", "S"];
    var out = [];
    var d = new Date();
    var dow = (d.getDay() + 6) % 7;
    var monday = new Date(d.getFullYear(), d.getMonth(), d.getDate() - dow);
    for (var i = 0; i < 7; i++) {
      var dd = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i);
      var st = stamp(dd);
      out.push({ label: labels[i], today: st === today,
                 filled: state.days.indexOf(st) > -1 });
    }
    return out;
  }
  function progressOf(def) {
    var v = 0;
    try { v = def.progress(); } catch (e) {}
    return Math.max(0, Math.min(v, def.target));
  }
  function nextUp() {
    var best = null;
    ALL.forEach(function (def) {
      if (state.badges.indexOf(def.id) > -1) return;
      var p = progressOf(def);
      var ratio = p / def.target;
      if (!best || ratio > best.ratio || (ratio === best.ratio && def.target < best.def.target)) {
        best = { def: def, p: p, ratio: ratio };
      }
    });
    return best;
  }

  function ensureModal() {
    if (modal) return modal;
    modal = el("div", "ach-modal");
    modal.hidden = true;
    modal.innerHTML =
      '<div class="ach-back" data-close></div>' +
      '<div class="ach-card" role="dialog" aria-modal="true" aria-labelledby="ach-title" aria-describedby="ach-desc">' +
        '<button class="ach-x" type="button" aria-label="Close achievements" data-close>×</button>' +
        '<div class="ach-head">' +
          '<span class="ach-kicker">achievements</span>' +
          '<h2 class="ach-title" id="ach-title">Your lab record</h2>' +
          '<p class="ach-sub" id="ach-desc">Every visit counts towards something. Track the streak, ' +
          'the pages you have explored and the badges still open.</p>' +
        '</div>' +
        '<div class="ach-stats"></div>' +
        '<div class="ach-progress" role="progressbar" aria-label="Achievements unlocked"><i></i></div>' +
        '<div class="ach-mid"><div class="ach-next"></div><div class="ach-week" role="list" aria-label="This week"></div></div>' +
        '<div class="ach-tabs" role="tablist" aria-label="Filter achievements">' +
          '<button class="ach-tab" type="button" role="tab" data-tab="all" aria-selected="true">All</button>' +
          '<button class="ach-tab" type="button" role="tab" data-tab="earned" aria-selected="false">Earned</button>' +
          '<button class="ach-tab" type="button" role="tab" data-tab="locked" aria-selected="false">Locked</button>' +
          '<span class="ach-count"></span>' +
        '</div>' +
        '<div class="ach-grid" role="tabpanel"></div>' +
        '<p class="ach-foot">Stored in this browser only — no account, no tracking, nothing sent anywhere.</p>' +
      '</div>';
    document.body.appendChild(modal);

    modal.addEventListener("click", function (e) {
      if (e.target.hasAttribute("data-close")) closePanel();
    });
    modal.querySelectorAll(".ach-tab").forEach(function (tab) {
      tab.addEventListener("click", function () {
        activeTab = tab.getAttribute("data-tab");
        renderPanel();
      });
    });
    document.addEventListener("keydown", function (e) {
      if (!modal || modal.hidden) return;
      if (e.key === "Escape") { e.preventDefault(); closePanel(); return; }
      if (e.key === "Tab") trapTab(e);
    });
    return modal;
  }

  function trapTab(e) {
    var focusables = modal.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])');
    if (!focusables.length) return;
    var first = focusables[0], last = focusables[focusables.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }

  function renderPanel() {
    var m = ensureModal();
    var s = currentStreak();
    var weeks = weekDays();
    var pct = TOTAL ? Math.round((earned / TOTAL) * 100) : 0;

    var stats = m.querySelector(".ach-stats");
    stats.innerHTML =
      '<div class="ach-stat"><span>streak</span><b>' + s + '<em>day' + (s === 1 ? "" : "s") + '</em></b></div>' +
      '<div class="ach-stat"><span>days here</span><b>' + distinctDays() + '</b></div>' +
      '<div class="ach-stat"><span>pages seen</span><b>' + state.pages.length + '</b></div>' +
      '<div class="ach-stat ach-stat--ring"><span class="ach-ring">' +
        '<svg viewBox="0 0 46 46"><circle class="ring-bg" cx="23" cy="23" r="19"></circle>' +
        '<circle class="ring-fill" cx="23" cy="23" r="19" stroke-dasharray="119.38" ' +
        'stroke-dashoffset="119.38"></circle></svg>' +
        '<span class="ring-txt">' + pct + '%</span></span>' +
        '<span class="ach-ring-txt"><span>unlocked</span><b>' + earned + ' / ' + TOTAL + '</b></span></div>';

    var bar = m.querySelector(".ach-progress > i");
    bar.parentNode.setAttribute("aria-valuenow", String(earned));
    bar.parentNode.setAttribute("aria-valuemax", String(TOTAL));
    requestAnimationFrame(function () { bar.style.width = pct + "%"; });

    var ring = m.querySelector(".ach-stat--ring .ring-fill");
    if (ring) requestAnimationFrame(function () {
      ring.setAttribute("stroke-dashoffset", String(119.38 * (1 - (TOTAL ? earned / TOTAL : 0))));
    });

    var week = m.querySelector(".ach-week");
    week.innerHTML = weeks.map(function (w) {
      return '<div class="cc-day' + (w.filled ? " on" : "") + (w.today ? " today" : "") +
        '" role="listitem" aria-label="' + w.label + (w.filled ? ", visited" : "") +
        (w.today ? ", today" : "") + '"><span>' + w.label + '</span><i aria-hidden="true">✓</i></div>';
    }).join("");

    var next = nextUp();
    var nextBox = m.querySelector(".ach-next");
    if (!next) {
      nextBox.className = "ach-next ach-next--done";
      nextBox.innerHTML = '<span class="ach-next-ico">🏆</span><div class="ach-next-body">' +
        '<span>all done</span><b>Every badge is yours</b><small>Nothing left to chase — enjoy the lab.</small></div>';
    } else {
      nextBox.className = "ach-next";
      nextBox.innerHTML = '<span class="ach-next-ico">' + next.def.icon + '</span>' +
        '<div class="ach-next-body"><span>next up</span><b>' + next.def.name + '</b>' +
        '<small>' + next.def.desc + ' — ' + next.p + ' / ' + next.def.target + '</small>' +
        '<div class="ach-next-bar"><i></i></div></div>';
      var nb = nextBox.querySelector(".ach-next-bar > i");
      var npct = Math.round((next.p / next.def.target) * 100);
      requestAnimationFrame(function () { nb.style.width = npct + "%"; });
    }

    m.querySelectorAll(".ach-tab").forEach(function (tab) {
      tab.setAttribute("aria-selected", tab.getAttribute("data-tab") === activeTab ? "true" : "false");
    });

    var list = ALL.filter(function (def) {
      var got = state.badges.indexOf(def.id) > -1;
      return activeTab === "all" || (activeTab === "earned" ? got : !got);
    });
    var grid = m.querySelector(".ach-grid");
    if (!list.length) {
      grid.innerHTML = '<p class="ach-empty">' +
        (activeTab === "earned" ? "Nothing earned yet — a single visit is all it takes to start."
                                : "Nothing locked. The whole set is yours.") + '</p>';
    } else {
      grid.innerHTML = list.map(function (def) {
        var got = state.badges.indexOf(def.id) > -1;
        var p = got ? def.target : progressOf(def);
        var pct2 = Math.round((p / def.target) * 100);
        var when = got && state.when[def.id] ? "earned " + fmtDate(state.when[def.id]) : p + " / " + def.target;
        return '<div class="ach-badge' + (got ? " got" : " lock") + '">' +
          '<div class="ach-badge-top"><span class="ach-ico" aria-hidden="true">' + def.icon + '</span>' +
          '<span class="ach-state">' + (got ? "earned" : "locked") + '</span></div>' +
          '<b>' + def.name + '</b><i>' + def.desc + '</i>' +
          (got ? '' : '<div class="ach-badge-bar"><span></span></div>') +
          '<small>' + when + '</small></div>';
      }).join("");
      grid.querySelectorAll(".ach-badge-bar > span").forEach(function (sp, i) {
        var def = list[i];
        var pct3 = Math.round((progressOf(def) / def.target) * 100);
        requestAnimationFrame(function () { sp.style.width = pct3 + "%"; });
      });
    }
    m.querySelector(".ach-count").textContent = earned + " / " + TOTAL + " unlocked";
  }

  function openPanel() {
    var m = ensureModal();
    lastFocus = document.activeElement;
    renderPanel();
    state.seen = earned;
    unseen = 0;
    save(state);
    if (pill) {
      pill.innerHTML = pillMarkup();
      pill.setAttribute("aria-expanded", "true");
      }
    m.hidden = false;
    document.documentElement.style.overflow = "hidden";
    requestAnimationFrame(function () {
      m.classList.add("open");
      var x = m.querySelector(".ach-x");
      if (x) x.focus();
    });
  }
  function closePanel() {
    if (!modal) return;
    modal.classList.remove("open");
    modal.hidden = true;
    document.documentElement.style.overflow = "";
    if (pill) pill.setAttribute("aria-expanded", "false");
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }

  /* keep a second tab's changes visible without a reload */
  window.addEventListener("storage", function (e) {
    if (e.key !== KEY) return;
    state = load() || state;
    earned = state.badges.length;
    mountPill();
    if (modal && !modal.hidden) renderPanel();
  });
})();
