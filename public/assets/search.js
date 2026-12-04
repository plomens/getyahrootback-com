// Static, private site search. Loads one JSON index and ranks in the browser.
(function () {
  "use strict";

  var form = document.querySelector(".search-form");
  var input = document.getElementById("q");
  var list = document.getElementById("search-results");
  var status = document.getElementById("search-status");
  var count = document.getElementById("search-count");
  if (!form || !input || !list || !status) return;

  var index = null;
  var loading = null;
  var active = -1;
  var timer = 0;

  function load() {
    if (index) return Promise.resolve(index);
    if (loading) return loading;
    status.textContent = "Loading the index…";
    loading = fetch("/assets/search-index.json", { credentials: "same-origin" })
      .then(function (r) {
        if (!r.ok) throw new Error("index " + r.status);
        return r.json();
      })
      .then(function (data) {
        index = data;
        if (count) count.textContent = data.length + " pages indexed.";
        status.textContent = "";
        return data;
      })
      .catch(function () {
        status.textContent = "Search is unavailable right now. You can still browse the device wiki.";
        throw new Error("index unavailable");
      });
    return loading;
  }

  function norm(s) {
    return String(s || "").toLowerCase()
      .replace(/([a-z])([0-9])/g, "$1 $2")
      .replace(/([0-9])([a-z])/g, "$1 $2")
      .replace(/[^a-z0-9]+/g, " ").trim();
  }

  function terms(q) {
    return norm(q).split(" ").filter(function (t) { return t.length > 1; }).map(function (t) {
      return t.length > 3 && t.endsWith("s") ? t.slice(0, -1) : t;
    });
  }

  var GROUPS = {
    devices: ["devices"],
    guides: ["methods", "root-payloads", "root-tips", "firmware", "edl", "adb", "troubleshoot", "glossary", "ios"],
    downloads: ["downloads", "apks", "programs", "tools"],
    projects: ["fold6", "nethunter", "rabbit-r1", "r1-journey", "stemcell", "crucible", "packs", "journeys"],
    research: ["research", "evidence", "breakthroughs", "cves", "playground"],
    community: ["community", "credits", "donate", "corrections"],
    about: ["about", "security", "privacy", "terms", "status", "search", "start", "offline", "unbolt", "home"]
  };
  function groupOf(c) {
    for (var g in GROUPS) {
      if (GROUPS[g].indexOf(c) !== -1) return g;
    }
    return "other";
  }

  function score(page, ts) {
    var title = norm(page.t);
    var head = norm(page.h);
    var desc = norm(page.d);
    var body = norm(page.k);
    var url = norm(page.u);
    var total = 0;
    for (var i = 0; i < ts.length; i++) {
      var t = ts[i];
      var hit = 0;
      if (title.indexOf(t) !== -1) hit += 12;
      if (url.indexOf(t) !== -1) hit += 8;
      if (head.indexOf(t) !== -1) hit += 6;
      if (desc.indexOf(t) !== -1) hit += 4;
      if (body.indexOf(t) !== -1) hit += 1;
      if (!hit) return 0; // every term must appear somewhere
      total += hit;
    }
    if (ts.length > 1 && title.indexOf(ts.join(" ")) !== -1) total += 20;
    return total;
  }

  function snippet(page, ts) {
    var text = (page.d && page.d.length > 30) ? page.d : (page.k || "");
    text = text.replace(/^home\s*\/\s*devices\/[^\s]+\s*\/\s*/i, "")
               .replace(/^home\s*\/\s*[^\s]+\s*\/\s*/i, "")
               .replace(/^home\s*\/\s*/i, "")
               .replace(/\s+/g, " ").trim();
    if (text.length > 180) text = text.slice(0, 177).trim() + "…";
    return text;
  }

  function clear() {
    list.textContent = "";
    active = -1;
  }

  function render(results, q) {
    clear();
    if (!results.length) {
      status.textContent = "No matches for “" + q + "”. Try fewer or shorter words.";
      return;
    }
    status.textContent = results.length + " result" + (results.length === 1 ? "" : "s") + " for “" + q + "”";
    results.forEach(function (r) {
      var li = document.createElement("li");
      li.className = "search-result";
      var a = document.createElement("a");
      var u = String(r.u || "");
      a.href = (u.charAt(0) === "/" && u.charAt(1) !== "/") ? u : "#";
      var t = document.createElement("span");
      t.className = "search-title";
      t.textContent = r.t.replace(/\s+—\s+Unbolt.*$/, "");
      var d = document.createElement("span");
      d.className = "search-snippet";
      d.textContent = snippet(r, terms(q));
      a.appendChild(t);
      a.appendChild(d);
      li.appendChild(a);
      list.appendChild(li);
    });
  }

  function run(q) {
    var ts = terms(q);
    if (!ts.length) {
      clear();
      status.textContent = "";
      return;
    }
    load().then(function (data) {
      var sel = document.getElementById("search-section");
      var group = sel ? sel.value : "";
      var vonly = !!(document.getElementById("search-verified") && document.getElementById("search-verified").checked);
      var ranked = data
        .map(function (p) { return { p: p, s: score(p, ts) }; })
        .filter(function (x) { return x.s > 0; })
        .filter(function (x) { return !group || groupOf(x.p.c) === group; })
        .filter(function (x) { return !vonly || x.p.v === 1; })
        .sort(function (a, b) { return b.s - a.s || a.p.u.localeCompare(b.p.u); })
        .slice(0, 24)
        .map(function (x) { return x.p; });
      render(ranked, q);
      var url = new URL(location.href);
      url.searchParams.set("q", q);
      if (group) url.searchParams.set("section", group); else url.searchParams.delete("section");
      if (vonly) url.searchParams.set("verified", "1"); else url.searchParams.delete("verified");
      history.replaceState(null, "", url);
    }).catch(function () {});
  }

  function focusResult(delta) {
    var links = list.querySelectorAll("a");
    if (!links.length) return;
    active = Math.max(0, Math.min(links.length - 1, active + delta));
    links[active].focus();
  }

  input.addEventListener("input", function () {
    clearTimeout(timer);
    timer = setTimeout(function () { run(input.value.trim()); }, 140);
  });
  var sectionSel = document.getElementById("search-section");
  if (sectionSel) {
    sectionSel.addEventListener("change", function () { run(input.value.trim()); });
  }
  var verBox = document.getElementById("search-verified");
  if (verBox) {
    verBox.addEventListener("change", function () { run(input.value.trim()); });
  }

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    run(input.value.trim());
  });

  list.addEventListener("keydown", function (e) {
    if (e.key === "ArrowDown") { e.preventDefault(); focusResult(1); }
    if (e.key === "ArrowUp") { e.preventDefault(); focusResult(-1); }
    if (e.key === "Escape") { input.focus(); input.select(); }
  });

  document.addEventListener("keydown", function (e) {
    var tag = (document.activeElement && document.activeElement.tagName) || "";
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
      e.preventDefault(); input.focus(); input.select();
    } else if (e.key === "/" && !/^(INPUT|TEXTAREA|SELECT)$/.test(tag)) {
      e.preventDefault(); input.focus(); input.select();
    }
  });

  var q = new URLSearchParams(location.search).get("q") || "";
  var sec = new URLSearchParams(location.search).get("section") || "";
  if (sec) { var sel = document.getElementById("search-section"); if (sel) sel.value = sec; }
  if (new URLSearchParams(location.search).get("verified") === "1") { var vb = document.getElementById("search-verified"); if (vb) vb.checked = true; }
  if (q) {
    input.value = q;
    run(q);
  }
})();
