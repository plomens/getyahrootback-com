// Compare a user-supplied SHA-256 with the published versions.json manifest.
(function () {
  "use strict";
  var form = document.getElementById("verify-form");
  var select = document.getElementById("verify-file");
  var input = document.getElementById("verify-hash");
  var result = document.getElementById("verify-result");
  if (!form || !select || !input || !result) return;

  var artifacts = [];

  var NAMES = { polyqon: "PolyQon", "polyqon-xposed": "PolyQon Xposed", "unbolt-hub": "Unbolt Hub",
    "unbolt-home": "Unbolt Home", rootforge: "RootForge", orbit: "Orbit" };
  function label(name) {
    return NAMES[name] || name.replace(/-/g, " ").replace(/\b\w/g, function (c) { return c.toUpperCase(); });
  }

  function size(n) {
    if (!n) return "";
    if (n >= 1048576) return (n / 1048576).toFixed(1) + " MiB";
    return Math.round(n / 1024) + " KiB";
  }

  fetch("/assets/versions.json", { credentials: "same-origin" })
    .then(function (r) { return r.ok ? r.json() : null; })
    .then(function (data) {
      if (!data || !data.tools) throw new Error("manifest unavailable");
      Object.keys(data.tools).forEach(function (key) {
        var tool = data.tools[key];
        ["apk", "deb", "exe"].forEach(function (kind) {
          if (!tool[kind] || !tool[kind + "Sha256"]) return;
          artifacts.push({
            id: key + ":" + kind,
            name: label(key) + " — " + kind.toUpperCase(),
            version: tool[kind + "Version"] || tool.desktopVersion || tool.version || "",
            size: tool[kind + "Size"],
            sha: String(tool[kind + "Sha256"]).toLowerCase()
          });
        });
      });
      artifacts.sort(function (a, b) { return a.name.localeCompare(b.name); });
      artifacts.forEach(function (a) {
        var opt = document.createElement("option");
        opt.value = a.id;
        opt.textContent = a.name + (a.version ? " " + a.version : "") + (a.size ? " · " + size(a.size) : "");
        select.appendChild(opt);
      });
      if (!artifacts.length) result.textContent = "The manifest has no artifacts to verify.";
    })
    .catch(function () {
      result.textContent = "Could not load the manifest. Check the hash against the value printed on the card.";
      result.className = "verify-result bad";
    });

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    var chosen = artifacts.filter(function (a) { return a.id === select.value; })[0];
    var got = input.value.trim().toLowerCase().replace(/\s+/g, "");
    result.className = "verify-result";
    if (!chosen) {
      result.textContent = "Pick an artifact first.";
      result.className = "verify-result bad";
      return;
    }
    if (!/^[a-f0-9]{64}$/.test(got)) {
      result.textContent = "That is not a SHA-256 hash — it should be 64 hex characters.";
      result.className = "verify-result bad";
      return;
    }
    if (got === chosen.sha) {
      result.textContent = "Match. " + chosen.name + (chosen.version ? " " + chosen.version : "") +
        (chosen.size ? " · " + size(chosen.size) : "") + " is the published build.";
      result.className = "verify-result ok";
    } else {
      result.textContent = "No match. Expected " + chosen.sha + " — do not install the file you have.";
      result.className = "verify-result bad";
    }
  });
})();
