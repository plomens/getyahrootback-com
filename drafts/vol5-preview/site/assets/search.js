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
    return String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  }

  function terms(q) {
    return norm(q).split(" ").filter(function (t) { return t.length > 1; }).map(function (t) {
      return t.length > 3 && t.endsWith("s") ? t.slice(0, -1) : t;
    });
  }

  function score(page, ts) {
    var title = norm(page.t);
    var head = norm(page.h);
    var desc = norm(page.d);
    var body = norm(page.k);
    var total = 0;
    for (var i = 0; i < ts.length; i++) {
      var t = ts[i];
      var hit = 0;
      if (title.indexOf(t) !== -1) hit += 12;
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
      a.href = r.u;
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
      var ranked = data
        .map(function (p) { return { p: p, s: score(p, ts) }; })
        .filter(function (x) { return x.s > 0; })
        .sort(function (a, b) { return b.s - a.s || a.p.u.localeCompare(b.p.u); })
        .slice(0, 24)
        .map(function (x) { return x.p; });
      render(ranked, q);
      var url = new URL(location.href);
      url.searchParams.set("q", q);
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
  if (q) {
    input.value = q;
    run(q);
  }
})();
