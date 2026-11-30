// GetYahRootBack — first-party download counters.
// The worker counts every artifact served from /downloads/ (Durable Object);
// this fills the numbers in. No cookies, no third-party script, no fingerprint.
(function () {
  "use strict";
  var links = document.querySelectorAll('a[href^="/downloads/"][download]');
  var totalEl = document.getElementById("dl-total");
  if (!links.length) return;

  function fmt(n) {
    if (n >= 1000000) return (n / 1000000).toFixed(1).replace(/\.0$/, "") + "M";
    if (n >= 1000) return (n / 1000).toFixed(1).replace(/\.0$/, "") + "k";
    return String(n);
  }
  function label(n) {
    // the counter shipped on this date; earlier downloads were never recorded,
    // so never claim these are lifetime totals
    return (n === 1 ? "1 download" : fmt(n) + " downloads") + " since 4 Nov 2026";
  }

  fetch("/__downloads__", { headers: { accept: "application/json" } })
    .then(function (r) { return r.ok ? r.json() : null; })
    .then(function (d) {
      if (!d || !d.files) return;
      var shown = 0;
      links.forEach(function (a) {
        var file = a.getAttribute("href").replace("/downloads/", "");
        var n = d.files[file];
        if (!n) {
          // never leave a stale/empty pill behind
          var old = a.querySelector(".dl-count");
          if (old) old.remove();
          return;
        }
        var s = a.querySelector(".dl-count");
        if (!s) {
          s = document.createElement("span");
          s.className = "dl-count";
          a.appendChild(s);
        }
        s.textContent = fmt(n);
        s.title = label(n);
        s.setAttribute("aria-label", label(n));
        shown++;
      });
      if (el_totalOk(totalEl, d.total)) {
        totalEl.textContent = fmt(d.total) + " downloads served";
        totalEl.hidden = false;
      }
      document.documentElement.dataset.dlCounted = String(shown);
    })
    .catch(function () { /* counters must never break the page */ });

  function el_totalOk(el, n) { return !!el && !!n; }
})();
