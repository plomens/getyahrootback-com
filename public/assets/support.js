// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright 2026, Unbolt Inc.
// Support form: posts the report to /__report__ (the same intake the apps use).
(function () {
  var form = document.getElementById('supForm');
  if (!form) return;
  var status = document.getElementById('supStatus');
  var send = document.getElementById('supSend');

  form.addEventListener('submit', function (ev) {
    ev.preventDefault();
    var message = form.message.value.trim();
    if (!message) {
      status.textContent = 'Write what happened first.';
      status.className = 'sup-status err';
      return;
    }
    var type = form.type.value;
    var version = form.version.value.trim();
    send.disabled = true;
    status.textContent = 'Sending…';
    status.className = 'sup-status';

    fetch('/__report__', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type: type,
        name: form.name.value.trim(),
        message: (version ? '[' + version + '] ' : '') + message,
        website: form.website.value
      })
    }).then(function (r) { return r.json().catch(function () { return {}; }); })
      .then(function (res) {
        if (res && res.ok) {
          form.reset();
          status.textContent = 'Sent. Thank you — it is in the queue.';
          status.className = 'sup-status ok';
        } else {
          status.textContent = (res && res.error) ? ('Not sent: ' + res.error) : 'Not sent — try email instead.';
          status.className = 'sup-status err';
        }
      })
      .catch(function () {
        status.textContent = 'Not sent — network blocked it. Email support@getyahrootback.com instead.';
        status.className = 'sup-status err';
      })
      .then(function () { send.disabled = false; });
  });
})();
