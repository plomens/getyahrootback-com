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
  var vis = document.getElementById("dev-visible");
  var cards = document.querySelectorAll(".track");

  function apply() {
    var shown = 0;
    cards.forEach(function (card) {
      var ok = !only || !only.checked || !!card.querySelector(".card-fresh.ok");
      if (ok && fu && fu.value) ok = card.getAttribute("data-unlock") === fu.value;
      if (ok && fa && fa.value) ok = card.getAttribute("data-android") === fa.value;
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
  [only, fu, fa].forEach(function (el) { if (el) el.addEventListener("change", apply); });
  apply();
})();
