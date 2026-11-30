// Unbolt Inc. — device submission form.
// POSTs to /api/device-submit (same-origin fetch, CSP-safe), shows a confirmation.
(function () {
  "use strict";
  var form = document.getElementById("devsub-form");
  if (!form) return;

  var status = document.getElementById("ds-status");
  var send = document.getElementById("ds-send");

  var field = function (id) {
    var el = document.getElementById(id);
    return el ? el.value.trim() : "";
  };

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    var brand = field("ds-brand");
    var model = field("ds-model");
    var methods = field("ds-methods");
    if (!brand || !model || !methods) {
      status.textContent = "brand, model and root methods are needed.";
      return;
    }
    if (send) { send.disabled = true; send.textContent = "sending…"; }
    fetch("/api/device-submit", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        brand: brand,
        model: model,
        android: field("ds-android"),
        kernel: field("ds-kernel"),
        soc: field("ds-soc"),
        bootloader: field("ds-bootloader"),
        methods: methods,
        unlock: field("ds-unlock"),
        gotchas: field("ds-gotchas"),
        sources: field("ds-sources"),
        official_spec_url: field("ds-official"),
        handle: field("ds-handle")
      })
    })
      .then(function (r) { return r.json().then(function (d) { return { ok: r.ok, d: d }; }); })
      .then(function (res) {
        if (res.ok && res.d.ok) {
          status.textContent = "thanks — it's in the queue. once checked, it goes live under the right make + model.";
          form.reset();
        } else if (res.d && res.d.error === "rate limited") {
          status.textContent = "slow down — try again in a bit.";
        } else {
          status.textContent = "something went wrong — try again?";
        }
      })
      .catch(function () {
        status.textContent = "network error — try again?";
      })
      .finally(function () {
        if (send) { send.disabled = false; send.textContent = "submit"; }
      });
  });
})();
