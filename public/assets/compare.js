/* Device compare — reads the same index as the wiki, no network calls beyond it. */
(function () {
  "use strict";
  var a = document.getElementById("cmp-a");
  var b = document.getElementById("cmp-b");
  var out = document.getElementById("cmp-out");
  if (!a || !b || !out) return;

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function val(d, k) { var v = d[k]; return v && v !== "—" ? v : "not recorded"; }

  fetch("/assets/devices-index.json", { credentials: "same-origin" })
    .then(function (r) { return r.ok ? r.json() : null; })
    .then(function (data) {
      if (!data) throw new Error("index unavailable");
      var sorted = data.slice().sort(function (x, y) { return x.title.localeCompare(y.title); });
      [a, b].forEach(function (sel) {
        var blank = document.createElement("option");
        blank.value = ""; blank.textContent = "Choose a device…";
        sel.appendChild(blank);
        var groups = {};
        sorted.forEach(function (d) { (groups[d.brand] = groups[d.brand] || []).push(d); });
        Object.keys(groups).sort().forEach(function (brand) {
          var og = document.createElement("optgroup");
          og.label = brand;
          groups[brand].forEach(function (d) {
            var o = document.createElement("option");
            o.value = d.slug; o.textContent = d.title;
            og.appendChild(o);
          });
          sel.appendChild(og);
        });
      });

      function render() {
        if (!a.value || !b.value) {
          out.innerHTML = '<p class="muted">Choose two devices to compare.</p>';
          return;
        }
        var A = data.filter(function (d) { return d.slug === a.value; })[0];
        var B = data.filter(function (d) { return d.slug === b.value; })[0];
        if (!A || !B) return;
        function row(label, av, bv) {
          return "<tr><th>" + label + "</th><td>" + esc(av) + "</td><td>" + esc(bv) + "</td></tr>";
        }
        function verified(d) {
          if (d.verified) return "officially verified" + (d.last_verified ? " — " + d.last_verified : "");
          return "community stub — awaiting an official source";
        }
        out.innerHTML =
          '<div class="m-table-wrap"><table class="m-table compare-table">' +
          "<thead><tr><th></th><th>" + esc(A.title) + "</th><th>" + esc(B.title) + "</th></tr></thead><tbody>" +
          row("Brand", A.brand, B.brand) +
          row("Released", val(A, "released"), val(B, "released")) +
          row("Android", val(A, "android"), val(B, "android")) +
          row("Kernel", val(A, "kernel"), val(B, "kernel")) +
          row("SoC", val(A, "soc"), val(B, "soc")) +
          row("Bootloader", val(A, "bootloader"), val(B, "bootloader")) +
          row("Root route", val(A, "status"), val(B, "status")) +
          row("Verification", verified(A), verified(B)) +
          '<tr><th>Page</th><td><a href="/devices/' + esc(A.slug) + '/">open</a></td><td><a href="/devices/' + esc(B.slug) + '/">open</a></td></tr>' +
          "</tbody></table></div>";
      }
      a.addEventListener("change", render);
      b.addEventListener("change", render);
      var qs = new URLSearchParams(location.search);
      if (qs.get("a")) a.value = qs.get("a");
      if (qs.get("b")) b.value = qs.get("b");
      if (a.value || b.value) render();
    })
    .catch(function () {
      out.innerHTML = '<p class="muted">The device index could not be loaded. Try again, or open <a href="/devices/">the wiki</a>.</p>';
    });
})();
