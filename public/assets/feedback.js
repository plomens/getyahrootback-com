// GetYahRootBack — feedback form submit.
// POSTs to /api/feedback (same-origin fetch, CSP-safe), shows a confirmation.
(function () {
  "use strict";
  var form = document.getElementById("feedback-form");
  if (!form) return;

  var status = document.getElementById("fb-status");
  var send = document.getElementById("fb-send");

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    var name = document.getElementById("fb-name").value.trim();
    var type = document.getElementById("fb-type").value;
    var message = document.getElementById("fb-message").value.trim();
    if (!message) {
      status.textContent = "please write a message first.";
      return;
    }
    if (send) { send.disabled = true; send.textContent = "sending…"; }
    fetch("/api/feedback", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: name, type: type, message: message })
    })
      .then(function (r) { return r.json().then(function (d) { return { ok: r.ok, d: d }; }); })
      .then(function (res) {
        if (res.ok && res.d.ok) {
          status.textContent = "thanks — got it. we read every one.";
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
        if (send) { send.disabled = false; send.textContent = "send"; }
      });
  });
})();
