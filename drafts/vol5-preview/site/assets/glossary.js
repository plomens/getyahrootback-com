/* Glossary filter — local only, no network. */
(function () {
  "use strict";
  var input = document.getElementById("gloss-filter");
  var list = document.getElementById("gloss-list");
  if (!input || !list) return;
  var items = Array.prototype.slice.call(list.querySelectorAll(":scope > .gloss"));
  var count = document.getElementById("gloss-count");
  var empty = document.getElementById("gloss-empty");

  function apply() {
    var q = input.value.trim().toLowerCase();
    var shown = 0;
    items.forEach(function (el) {
      var hit = !q || (el.getAttribute("data-term") || "").indexOf(q) > -1;
      el.hidden = !hit;
      if (hit) shown++;
    });
    if (count) count.textContent = shown + (shown === 1 ? " term" : " terms");
    if (empty) empty.hidden = shown > 0;
  }
  input.addEventListener("input", apply);
  apply();
})();
