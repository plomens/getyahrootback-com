// Unbolt Inc. — device map brand tabs.
// Tabs filter the brand panels; deep-linkable via /devices/#samsung.
(function () {
  "use strict";
  var tabs = document.getElementById("brand-tabs");
  if (!tabs) return;

  var panels = document.querySelectorAll(".brand-panel");
  var btns = tabs.querySelectorAll(".brand-tab");

  function select(brand, focusTab) {
    btns.forEach(function (b) {
      var active = b.dataset.brand === brand;
      b.classList.toggle("active", active);
      b.setAttribute("aria-selected", active ? "true" : "false");
      b.setAttribute("tabindex", active ? "0" : "-1");
      if (active && focusTab) b.focus();
    });
    activeBrand = brand;
    panels.forEach(function (p) {
      p.hidden = p.dataset.brand !== brand;
    });
    try { history.replaceState(null, "", "#" + brand); } catch (e) { /* noop */ }
  }

  btns.forEach(function (b, index) {
    b.addEventListener("click", function () { select(b.dataset.brand, false); });
    b.addEventListener("keydown", function (event) {
      var next = -1;
      if (event.key === "ArrowRight" || event.key === "ArrowDown") {
        next = (index + 1) % btns.length;
      } else if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
        next = (index - 1 + btns.length) % btns.length;
      } else if (event.key === "Home") {
        next = 0;
      } else if (event.key === "End") {
        next = btns.length - 1;
      }
      if (next >= 0) {
        event.preventDefault();
        select(btns[next].dataset.brand, true);
      }
    });
  });

  var initial = (location.hash || "").replace("#", "");
  var found = false;
  btns.forEach(function (b) {
    if (b.dataset.brand === initial) {
      found = true;
      select(initial);
    }
  });
  if (!found && btns.length) {
    select(btns[0].dataset.brand);
  }

  // Filters: verified, unlock state and Android version all combine.
  var only = document.getElementById("verifiedOnly");
  var fu = document.getElementById("filter-unlock");
  var fa = document.getElementById("filter-android");
  var fc = document.getElementById("filter-check");
  var fk = document.getElementById("filter-kernel");
  var fo = document.getElementById("filter-oneui");
  var fq = document.getElementById("filter-q");
  var vis = document.getElementById("dev-visible");
  var activeBrand = null;
  var cards = document.querySelectorAll(".track");

  function apply() {
    var shown = 0;
    cards.forEach(function (card) {
      var ok = !only || !only.checked || !!card.querySelector(".card-fresh.ok");
      if (ok && fu && fu.value) ok = card.getAttribute("data-unlock") === fu.value;
      if (ok && fa && fa.value) ok = card.getAttribute("data-android") === fa.value;
      if (ok && fk && fk.value) ok = card.getAttribute("data-kernel") === fk.value;
      if (ok && fo && fo.value) ok = card.getAttribute("data-oneui") === fo.value;
      if (ok && fc && fc.value) ok = card.getAttribute("data-check") === fc.value;
      if (ok && fq && fq.value) {
        var q = fq.value.trim().toLowerCase();
        var hay = (card.dataset.title || "") + " " + (card.textContent || "") + " " + (card.dataset.brand || "");
        ok = hay.toLowerCase().indexOf(q) !== -1;
      }
      card.style.display = ok ? "" : "none";
      if (ok) shown++;
    });
    if (vis) vis.textContent = shown + " shown";
    // if the active brand has nothing left, jump to the first panel that does
    if ((only && only.checked) || (fu && fu.value) || (fa && fa.value)) {
      var first = document.querySelector(".brand-panel .track:not([style*='none'])");
      var panel = first ? first.closest(".brand-panel") : null;
      if (panel) select(panel.dataset.brand);
    }
  }
  [only, fu, fa, fc, fk, fo].forEach(function (el) { if (el) el.addEventListener("change", apply); });
  if (fq) fq.addEventListener("input", function () {
    var searching = !!fq.value.trim();
    panels.forEach(function (p) { p.hidden = searching ? false : p.dataset.brand !== activeBrand; });
    apply();
  });
  btns.forEach(function (b) {
    b.addEventListener("click", function () {
      if (fq) fq.value = "";
      panels.forEach(function (p) { p.hidden = p.dataset.brand !== b.dataset.brand; });
      apply();
    });
  });
  apply();

  var fs = document.getElementById("filter-sort");
  function applySort() {
    var mode = fs ? fs.value : "";
    document.querySelectorAll(".brand-panel .track-grid").forEach(function (grid) {
      var cards = Array.prototype.slice.call(grid.querySelectorAll(":scope > .track"));
      cards.sort(function (x, y) {
        var rank = { verified: 0, checked: 1, stub: 2 };
        if (mode === "az") return x.dataset.title.localeCompare(y.dataset.title);
        if (mode === "newest") return (Number(y.dataset.year) || 0) - (Number(x.dataset.year) || 0) || x.dataset.title.localeCompare(y.dataset.title);
        if (mode === "verified") {
          var d = (rank[x.dataset.check] == null ? 3 : rank[x.dataset.check]) - (rank[y.dataset.check] == null ? 3 : rank[y.dataset.check]);
          return d || x.dataset.title.localeCompare(y.dataset.title);
        }
        return (Number(x.dataset.order) || 0) - (Number(y.dataset.order) || 0);
      });
      cards.forEach(function (c) { grid.appendChild(c); });
    });
  }
  if (fs) fs.addEventListener("change", applySort);
})();
