// Unbolt community counter — fetches live visit totals and renders a hero pill.
// CSP-safe: no inline script, all styling applied via JS (not blocked by style-src).
(function () {
  "use strict";
  var host = document.getElementById("visitor-counter");
  if (!host) return;

  function fmt(n) { return Number(n || 0).toLocaleString("en-US"); }

  fetch("/__counter__", { cache: "no-store" })
    .then(function (r) { if (!r.ok) throw 0; return r.json(); })
    .then(function (d) {
      if (!d || !isFinite(Number(d.total))) throw 0;
      var uniques = isFinite(Number(d.uniques)) ? Number(d.uniques) : 0;
      var pill = document.createElement("span");
      pill.style.display = "inline-flex";
      pill.style.alignItems = "center";
      pill.style.gap = "12px";
      pill.style.background = "color-mix(in srgb, var(--panel) 76%, transparent)";
      pill.style.border = "1px solid color-mix(in srgb, var(--page-accent) 36%, var(--border))";
      pill.style.borderRadius = "999px";
      pill.style.padding = "12px 22px";
      pill.style.maxWidth = "100%";
      pill.style.flexWrap = "wrap";
      pill.style.boxShadow = "0 0 24px var(--page-accent-soft), inset 0 1px 0 rgba(255,255,255,0.10)";

      var dot = document.createElement("span");
      dot.style.width = "9px";
      dot.style.height = "9px";
      dot.style.borderRadius = "50%";
      dot.style.background = "var(--green)";
      dot.style.boxShadow = "0 0 12px var(--green)";
      dot.style.flexShrink = "0";

      var big = document.createElement("span");
      big.style.fontSize = "22px";
      big.style.fontWeight = "700";
      big.style.color = "var(--text)";
      big.style.letterSpacing = "0.4px";
      big.textContent = fmt(Number(d.total));

      var lab = document.createElement("span");
      lab.style.display = "flex";
      lab.style.flexDirection = "column";
      lab.style.lineHeight = "1.35";
      lab.style.minWidth = "0";

      var t1 = document.createElement("span");
      t1.style.fontSize = "11px";
      t1.style.textTransform = "uppercase";
      t1.style.letterSpacing = "1.6px";
      t1.style.color = "var(--dim)";
      t1.style.whiteSpace = "nowrap";
      t1.textContent = "total visits (all time)";
      var t4 = document.createElement("span");
      t4.style.fontSize = "11px";
      t4.style.textTransform = "uppercase";
      t4.style.letterSpacing = "1.6px";
      t4.style.color = "var(--dim)";
      t4.style.whiteSpace = "nowrap";
      t4.textContent = fmt(uniques) + " community visits (unique)";

      var t2 = document.createElement("span");
      t2.style.fontSize = "12px";
      t2.style.color = "var(--dim)";
      t2.style.whiteSpace = "nowrap";
      t2.textContent = fmt(isFinite(Number(d.today)) ? Number(d.today) : 0) + " today";

      var t3 = document.createElement("span");
      t3.style.fontSize = "10px";
      t3.style.color = "var(--faint)";
      t3.style.letterSpacing = "0.02em";
      t3.style.whiteSpace = "normal";
      t3.textContent = "verified by Cloudflare statistics";

      lab.appendChild(t1);
      lab.appendChild(t2);
      lab.appendChild(t3);
      if (uniques) lab.appendChild(t4);
      pill.appendChild(dot);
      pill.appendChild(big);
      pill.appendChild(lab);

      host.appendChild(pill);
      host.style.display = "block";
      host.style.marginTop = "20px";
    })
    .catch(function () { host.style.display = "none"; });
})();
