/* Troubleshooting filter — local only. */
(function () {
  "use strict";
  var input = document.getElementById("trouble-filter");
  var list = document.getElementById("trouble-list");
  if (!input || !list) return;
  var items = Array.prototype.slice.call(list.querySelectorAll(":scope > .gloss"));
  var count = document.getElementById("trouble-count");
  function apply() {
    var q = input.value.trim().toLowerCase(), shown = 0;
    items.forEach(function (el) {
      var hit = !q || (el.getAttribute("data-term") || "").indexOf(q) > -1;
      el.hidden = !hit; if (hit) shown++;
    });
    if (count) count.textContent = shown + (shown === 1 ? " problem" : " problems");
  }
  input.addEventListener("input", apply);
  apply();
})();
