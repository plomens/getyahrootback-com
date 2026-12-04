(function () {
  "use strict";
  var q = document.getElementById("edl-search");
  if (!q) return;
  var count = document.getElementById("edl-count");
  var rows = [].slice.call(document.querySelectorAll('table[aria-label^="Samsung EDL loaders"] tr')).filter(function (r) { return r.querySelector("td"); });
  function run() {
    var v = q.value.trim().toLowerCase();
    var n = 0;
    rows.forEach(function (r) {
      var show = !v || r.textContent.toLowerCase().indexOf(v) !== -1;
      r.style.display = show ? "" : "none";
      if (show) n++;
    });
    if (count) count.textContent = n + " loader" + (n === 1 ? "" : "s") + " shown";
  }
  q.addEventListener("input", run);
  run();
})();
