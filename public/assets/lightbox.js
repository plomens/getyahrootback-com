// Unbolt Inc. — click-to-enlarge lightbox for screenshots.
// No inline handlers; overlay built with textContent/attributes only.
(function () {
  "use strict";
  var links = document.querySelectorAll("a.tool-shot-link");
  if (!links.length) return;

  var overlay = document.createElement("div");
  overlay.className = "lightbox";
  overlay.setAttribute("role", "dialog");
  overlay.setAttribute("aria-label", "image preview");
  var img = document.createElement("img");
  img.alt = "";
  var cap = document.createElement("p");
  cap.className = "lightbox-cap";
  var closeBtn = document.createElement("button");
  closeBtn.type = "button";
  closeBtn.className = "lightbox-close";
  closeBtn.textContent = "×";
  closeBtn.setAttribute("aria-label", "close preview");
  overlay.appendChild(closeBtn);
  overlay.appendChild(img);
  overlay.appendChild(cap);
  document.body.appendChild(overlay);

  function safeSrc(u) {
    var s = String(u || "").trim();
    if (s.charAt(0) === "/" && s.charAt(1) !== "/") return s;
    if (/^https:\/\//i.test(s)) return s;
    return "";
  }
  function open(link) {
    var src = safeSrc(link.getAttribute("data-full") || link.getAttribute("href"));
    if (!src) return;
    img.src = src;
    cap.textContent = link.getAttribute("data-cap") || "";
    overlay.classList.add("open");
  }
  function close() {
    overlay.classList.remove("open");
    img.src = "";
  }
  overlay.addEventListener("click", function (e) { if (e.target !== img) close(); });
  closeBtn.addEventListener("click", close);
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && overlay.classList.contains("open")) close();
  });
  links.forEach(function (l) {
    l.addEventListener("click", function (e) {
      e.preventDefault();
      open(l);
    });
  });
})();
