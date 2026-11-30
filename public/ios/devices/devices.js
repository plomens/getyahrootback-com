/* Device wiki: client-side filter + sort. No network, no storage. */
(function () {
  "use strict";
  var q = document.getElementById("ios-filter-q");
  var only = document.getElementById("ios-filter-jb");
  var count = document.getElementById("ios-filter-count");
  if (!q || !only) return;
  var groups = Array.prototype.slice.call(document.querySelectorAll(".ios-group"));

  function apply() {
    var needle = q.value.trim().toLowerCase();
    var checkm8Only = only.checked;
    var shown = 0;
    groups.forEach(function (g) {
      var rows = Array.prototype.slice.call(g.querySelectorAll("tbody tr"));
      var visible = 0;
      rows.forEach(function (tr) {
        var text = tr.textContent.toLowerCase();
        var hit = (!needle || text.indexOf(needle) !== -1) &&
                  (!checkm8Only || text.indexOf("checkm8") !== -1);
        tr.hidden = !hit;
        if (hit) visible++;
      });
      g.hidden = visible === 0;
      shown += visible;
    });
    if (count) {
      count.textContent = shown + " of " +
        groups.reduce(function (n, g) { return n + g.querySelectorAll("tbody tr").length; }, 0) +
        " devices shown";
    }
  }

  q.addEventListener("input", apply);
  only.addEventListener("change", apply);
  apply();

  /* Sort inside each group by one column, toggling direction. */
  document.querySelectorAll(".ios-sort").forEach(function (btn) {
    btn.addEventListener("click", function () {
      var idx = parseInt(btn.getAttribute("data-sort"), 10);
      var table = btn.closest("table");
      var tbody = table.querySelector("tbody");
      var asc = btn.getAttribute("data-dir") !== "asc";
      Array.prototype.forEach.call(table.querySelectorAll(".ios-sort"), function (b) {
        b.removeAttribute("data-dir");
        var th = b.closest("th");
        if (th) { th.removeAttribute("aria-sort"); }
      });
      btn.setAttribute("data-dir", asc ? "asc" : "desc");
      var headCell = btn.closest("th");
      if (headCell) { headCell.setAttribute("aria-sort", asc ? "ascending" : "descending"); }
      var rows = Array.prototype.slice.call(tbody.querySelectorAll("tr"));
      rows.sort(function (a, b) {
        var av = a.children[idx].textContent.trim().toLowerCase();
        var bv = b.children[idx].textContent.trim().toLowerCase();
        return (av < bv ? -1 : av > bv ? 1 : 0) * (asc ? 1 : -1);
      });
      rows.forEach(function (tr) { tbody.appendChild(tr); });
    });
  });
})();
