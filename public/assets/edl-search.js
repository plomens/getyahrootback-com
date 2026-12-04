/* EDL loader library search: filters every loader table on the page.
   External file because the site CSP forbids inline scripts. */
(function () {
  "use strict";
  var q = document.getElementById("edl-q");
  var out = document.getElementById("edl-count-search");
  if (!q) return;
  var tables = [].slice.call(document.querySelectorAll('table[aria-label^="Samsung EDL loaders"]'));
  if (!tables.length) return;
  var rows = [];
  tables.forEach(function (t) {
    [].slice.call(t.querySelectorAll("tbody tr")).forEach(function (tr) {
      rows.push({ tr: tr, text: tr.textContent.toLowerCase().replace(/\s+/g, " ") });
    });
  });
  function apply() {
    var needle = q.value.toLowerCase().trim();
    var shown = 0;
    rows.forEach(function (r) {
      var hit = !needle || r.text.indexOf(needle) >= 0;
      r.tr.hidden = !hit;
      if (hit) shown++;
    });
    /* hide a whole table if every one of its rows is filtered out */
    tables.forEach(function (t) {
      var body = t.querySelectorAll("tbody tr");
      var any = [].slice.call(body).some(function (tr) { return !tr.hidden; });
      t.hidden = !any;
    });
    if (out) out.textContent = needle ? shown + " of " + rows.length + " loaders match" : rows.length + " loaders";
  }
  q.addEventListener("input", apply);
  apply();
})();
