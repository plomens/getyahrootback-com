// Unbolt donate — copy-to-clipboard for [data-copy] buttons. CSP-safe, no deps.
(function () {
  "use strict";
  function legacy(t) {
    var ta = document.createElement("textarea");
    ta.value = t;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand("copy"); } catch (e) {}
    document.body.removeChild(ta);
  }
  document.querySelectorAll("[data-copy]").forEach(function (b) {
    b.addEventListener("click", function () {
      var t = b.getAttribute("data-copy") || "";
      var orig = b.textContent;
      var done = function () {
        b.textContent = "copied ✓";
        setTimeout(function () { b.textContent = orig; }, 1600);
      };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(t).then(done, function () { legacy(t); done(); });
      } else {
        legacy(t); done();
      }
    });
  });
})();
