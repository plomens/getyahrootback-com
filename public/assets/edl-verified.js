/* Verified loader index: search + 20-per-page pagination.
   Lives in a real file because the site CSP forbids inline scripts. */
(function () {
  "use strict";
  var rows = [], view = [], PAGE = 20, page = 0;
  function h(s) {
    return String(s).replace(/[&<>"]/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c];
    });
  }
  function safeUrl(u) {
    var s = String(u || "").trim();
    if (s.charAt(0) === "/" && s.charAt(1) !== "/") return s;
    if (/^https:\/\//i.test(s)) return s;
    return "#";
  }
  function kb(n) { return n ? Math.round(n / 1024) + " KB" : "—"; }
  function paint() {
    var start = page * PAGE, slice = view.slice(start, start + PAGE);
    document.querySelector("#tbl tbody").innerHTML = slice.map(function (m) {
      var href = safeUrl(m.url);
      var name = h(m.file);
      var cell = href === "#" ? name : '<a href="' + h(href) + '" rel="noopener noreferrer">' + name + "</a>";
      return '<tr><td><i class="dot ' + (m.tested ? "green" : "yellow") + '"></i></td>' +
        "<td>" + cell + "</td><td>" + h(m.arch) + "</td><td>" + kb(m.size) + "</td>" +
        "<td>" + h(m.root_cn.slice(0, 40)) + "</td>" +
        "<td><code>" + (m.root_spki_sha256 ? m.root_spki_sha256.slice(0, 16) + "…" : "—") + "</code></td>" +
        "<td><code>" + (m.sha256 ? m.sha256.slice(0, 16) + "…" : "—") + "</code></td></tr>";
    }).join("");
    var pages = Math.max(1, Math.ceil(view.length / PAGE));
    document.getElementById("count").textContent =
      (view.length ? (start + 1) + "–" + Math.min(start + PAGE, view.length) : "0") + " of " + view.length + " loaders";
    document.getElementById("pageinfo").textContent = "page " + (page + 1) + " / " + pages;
    document.getElementById("prev").disabled = page === 0;
    document.getElementById("next").disabled = page >= pages - 1;
  }
  function filter(q) {
    view = !q ? rows : rows.filter(function (m) {
      return m.file.toLowerCase().indexOf(q) >= 0 || m.arch === q ||
        m.root_cn.toLowerCase().indexOf(q) >= 0 || m.root_spki_sha256.toLowerCase().indexOf(q) >= 0;
    });
    page = 0;
    paint();
  }
  fetch("/edl/verified/manifest.json").then(function (r) { return r.json(); }).then(function (list) {
    rows = list; view = list; paint();
    document.getElementById("q").addEventListener("input", function (e) { filter(e.target.value.toLowerCase().trim()); });
    document.getElementById("prev").addEventListener("click", function () { if (page > 0) { page--; paint(); } });
    document.getElementById("next").addEventListener("click", function () { if ((page + 1) * PAGE < view.length) { page++; paint(); } });
  });
})();
