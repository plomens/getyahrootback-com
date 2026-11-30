// Unbolt Inc. — device lookup (plug in & identify).
// Loads the generated device index, matches the typed model, and renders the
// known info using textContent only (no innerHTML — injection-safe by design).
(function () {
  "use strict";
  var input = document.getElementById("pi-model");
  var box = document.getElementById("pi-result");
  var list = document.getElementById("pi-models");
  if (!input || !box) return;

  var INDEX = [];

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  function show(d, exact) {
    box.textContent = "";
    box.appendChild(el("p", "muted", (exact ? "Match: " : "Closest match: ") + d.title + " (" + d.brand + ")"));
    if (!exact) {
      box.appendChild(el("p", "muted",
        "This is the nearest documented model, not an exact name match — check the model number on the page before you flash anything."));
    }
    var card = el("div", "pi-card");
    var rows = [
      ["Brand", d.brand], ["Model", d.title],
      ["Android", d.android || "Unknown"], ["Kernel", d.kernel || "Unknown"],
      ["SoC", d.soc || "Unknown"], ["Released", d.released || "Unknown"],
      ["Bootloader", d.bootloader || "Unknown"],
      ["Root Status", d.status || "Unknown"]
    ];
    rows.forEach(function (r) {
      var row = el("div", "pi-row");
      row.appendChild(el("span", "pi-k", r[0]));
      row.appendChild(el("span", "pi-v", r[1]));
      card.appendChild(row);
    });
    box.appendChild(card);
    var go = el("a", "btn", "Open Full Device Page →");
    go.href = "/devices/" + d.slug + "/";
    box.appendChild(go);
    var notMine = el("p", "muted", "Wrong Device? Refine the Model or Submit the Right One.");
    box.appendChild(notMine);
  }

  function showMissing(q) {
    box.textContent = "";
    box.appendChild(el("p", "muted", "No Documented Match for \"" + q + "\" — Yet."));
    var submit = el("a", "btn", "+ Document This Device");
    submit.href = "/devices/submit/";
    box.appendChild(submit);
    box.appendChild(el("p", "muted",
      "Or Share It From the Orbit App (Share Info Button) — Read-Only, Checked Before It Goes Live."));
  }

  function norm(x) { return String(x || "").toLowerCase().replace(/[^a-z0-9]/g, ""); }
  // Title without the brand prefix: "Samsung Galaxy S25" -> "galaxy s25".
  function core(d) {
    var t = (d.title || "").toLowerCase().trim();
    var b = (d.brand || "").toLowerCase().trim();
    return (b && t.indexOf(b + " ") === 0) ? t.slice(b.length + 1) : t;
  }
  // Rank, never "first in the array": an alphabetical index puts
  // "Pixel 10 Pro XL" before "Pixel 10", which used to show the wrong guide.
  function rank(d, ql, qn) {
    var c = core(d);
    var slug = (d.slug || "").toLowerCase();
    var models = (d.model_numbers || []).map(norm);
    var aliases = (d.aliases || []).map(function (a) { return String(a).toLowerCase(); });
    if (models.indexOf(qn) >= 0) return 0;
    if (slug === ql || norm(slug) === qn) return 0;
    if (c === ql || aliases.indexOf(ql) >= 0) return 0;
    if (c.indexOf(ql + " ") === 0 || c.indexOf(ql + "+") === 0 || c.indexOf(ql + "(") === 0) return 1;
    if (c.indexOf(ql) >= 0) return 2;
    if (slug.indexOf(ql.replace(/\s+/g, "-")) >= 0) return 3;
    if (norm(d.title).indexOf(qn) >= 0) return 4;
    if (models.some(function (m) { return m.indexOf(qn) >= 0; })) return 5;
    if (aliases.some(function (a) { return a.indexOf(ql) >= 0; })) return 6;
    return 99;
  }

  function lookup(q) {
    q = (q || "").trim().toLowerCase().replace(/\s+/g, " ");
    if (!q) {
      box.textContent = "";
      box.appendChild(el("p", "muted", "Waiting for a Model…"));
      return;
    }
    var qn = norm(q);
    var ranked = INDEX
      .map(function (d) { return { d: d, r: rank(d, q, qn) }; })
      .filter(function (x) { return x.r < 99; })
      .sort(function (a, b) {
        return a.r - b.r || core(a.d).length - core(b.d).length ||
          String(a.d.title).localeCompare(String(b.d.title));
      });
    if (ranked.length) show(ranked[0].d, ranked[0].r === 0);
    else showMissing(q);
  }

  fetch("/assets/devices-index.json")
    .then(function (r) { return r.json(); })
    .then(function (data) {
      INDEX = data || [];
      INDEX.forEach(function (d) {
        var opt = document.createElement("option");
        opt.value = d.title;
        opt.label = d.brand + " — " + d.title;
        list.appendChild(opt);
      });
      var init = input.value.trim();
      if (init) lookup(init);
    })
    .catch(function () {
      box.textContent = "";
      box.appendChild(el("p", "muted", "Couldn't Load the Device Index — Try Refreshing."));
    });

  var timer = null;
  input.addEventListener("input", function () {
    clearTimeout(timer);
    var v = input.value;
    timer = setTimeout(function () { lookup(v); }, 200);
  });
})();

// Prevent the lookup form from submitting (the CSP forbids inline handlers).
var _pqForm = document.querySelector("form.feedback-form");
if (_pqForm) _pqForm.addEventListener("submit", function (e) { e.preventDefault(); });
