// GetYahRootBack — first-party download counters.
// The worker counts every artifact served from /downloads/ (Durable Object) and
// aggregates that history per product+platform (/__downloads__ -> products), so a new
// version never restarts the number at zero. No cookies, no third-party script, no
// fingerprint.
(function () {
  "use strict";
  var ARTIFACT = /\.(apk|deb|exe|zip|tar|gz|xz|msi|dmg|pdf|iso|img|bin|elf)$/i;
  var links = [].filter.call(
    document.querySelectorAll('a[href^="/downloads/"]'),
    function (a) {
      var href = (a.getAttribute("href") || "").split("?")[0];
      return ARTIFACT.test(href) && href.indexOf("/downloads/src/") !== 0;
    }
  );
  var placeholders = document.querySelectorAll("[data-dl]");
  var inTable = {};
  [].forEach.call(placeholders, function (s) { inTable[s.getAttribute("data-dl")] = true; });
  var totalEl = document.getElementById("dl-total");
  if (!links.length && !placeholders.length) return;

  function fmt(n) {
    if (n >= 1000000) return (n / 1000000).toFixed(1).replace(/\.0$/, "") + "M";
    if (n >= 1000) return (n / 1000).toFixed(1).replace(/\.0$/, "") + "k";
    return String(n);
  }
  function plural(n) { return n === 1 ? "1 download" : fmt(n) + " downloads"; }
  function sinceLabel(d, file) {
    // each platform's history starts when it started being counted; never claim
    // lifetime totals we do not have
    var ext = (file.match(/\.([a-z0-9]+)$/i) || [])[1];
    var iso = (d.since && ext && d.since[ext.toLowerCase()]) || "2026-11-04";
    var parts = iso.split("-");
    var months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    return Number(parts[2]) + " " + months[Number(parts[1]) - 1] + " " + parts[0];
  }

  fetch("/__downloads__", { headers: { accept: "application/json" } })
    .then(function (r) { return r.ok ? r.json() : null; })
    .then(function (d) {
      if (!d || !d.files) return;
      var shown = 0;
      links.forEach(function (a) {
        var file = (a.getAttribute("href") || "").split("?")[0].replace("/downloads/", "");
        var one = Number(d.files[file]) || 0;
        var product = d.fileProducts && d.fileProducts[file];
        var all = product && d.products && d.products[product] ? Number(d.products[product]) : 0;
        var n = all || one;
        // a table row that already reserves a [data-dl] slot does the counting itself
        if (inTable[file]) {
          var dup = a.querySelector(".dl-count");
          if (dup) dup.remove();
          return;
        }
        var pill = a.querySelector(".dl-count");
        if (!n) {
          // never leave a stale/empty pill behind — but a counted product always shows
          if (pill) pill.remove();
          return;
        }
        if (!pill) {
          pill = document.createElement("span");
          pill.className = "dl-count";
          a.appendChild(pill);
        }
        var title = product && all > one
          ? plural(all) + " for this app since " + sinceLabel(d, file) + " · this file: " + plural(one)
          : plural(one) + " since " + sinceLabel(d, file);
        pill.textContent = fmt(n);
        pill.title = title;
        pill.setAttribute("aria-label", title);
        if (product) {
          pill.setAttribute("data-dl-product", product);
          pill.setAttribute("data-dl-all", String(all));
          pill.setAttribute("data-dl-file", String(one));
        }
        shown++;
      });
      if (totalEl && d.total) {
        totalEl.textContent = fmt(d.total) + " downloads served";
        totalEl.hidden = false;
      }
      // Table rows (the EDL loader library) carry a bare [data-dl="<file>"] slot.
      // It is filled here, including a real 0 for a file nobody has pulled yet —
      // the loader corpus only started being counted on 2026-11-22.
      var filled = 0;
      [].forEach.call(placeholders, function (s) {
        var file = s.getAttribute("data-dl");
        var known = Object.prototype.hasOwnProperty.call(d.files, file);
        var n = known ? Number(d.files[file]) || 0 : 0;
        s.textContent = fmt(n);
        s.title = known
          ? plural(n) + " since " + sinceLabel(d, file)
          : "not downloaded yet · this file is being counted from 22 Nov 2026";
        s.setAttribute("data-dl-n", String(n));
        filled++;
      });
      document.documentElement.dataset.dlCounted = String(shown + filled);
    })
    .catch(function () { /* counters must never break the page */ });
})();

/* Platform filter — hides cards whose file set does not include the chosen OS. */
(function () {
  "use strict";
  var bar = document.getElementById("dl-platform");
  if (!bar) return;
  var cards = [].slice.call(document.querySelectorAll(".dl-card[data-platforms]"));
  bar.addEventListener("click", function (e) {
    var b = e.target.closest ? e.target.closest("button[data-plat]") : null;
    if (!b) return;
    var plat = b.getAttribute("data-plat");
    [].forEach.call(bar.querySelectorAll("button"), function (x) { x.classList.toggle("active", x === b); });
    cards.forEach(function (c) {
      var list = (c.getAttribute("data-platforms") || "").split(/\s+/);
      c.classList.toggle("ux-hidden", plat !== "all" && list.indexOf(plat) === -1);
    });
  });
})();

/* Detailed by default (owner, 2026-12-09): screenshots and every bullet show,
   "Compact view" hides them, and the choice sticks per browser. */
(function () {
  "use strict";
  var b = document.getElementById("dl-detail");
  if (!b) return;
  var KEY = "unbolt_dl_detail";
  var pref = null;
  try { pref = localStorage.getItem(KEY); } catch (e) {}
  function set(on) {
    document.body.classList.toggle("dl-detailed", on);
    b.textContent = on ? "Compact view" : "Detailed view";
    b.setAttribute("aria-pressed", on ? "true" : "false");
  }
  set(pref !== "0");
  b.addEventListener("click", function () {
    var on = !document.body.classList.contains("dl-detailed");
    set(on);
    try { localStorage.setItem(KEY, on ? "1" : "0"); } catch (e) {}
  });
})();

