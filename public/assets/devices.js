// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright 2026, Unbolt Inc.
// Brand tabs on /devices/: one panel at a time (16 panels, 366 links otherwise).
(function () {
  var tabs = document.querySelectorAll('.brand-tab');
  if (!tabs.length) return;
  function show(brand) {
    tabs.forEach(function (t) {
      var on = t.dataset.brand === brand;
      t.classList.toggle('active', on);
      t.setAttribute('aria-selected', on ? 'true' : 'false');
      t.tabIndex = on ? 0 : -1;
      var panel = document.getElementById(t.getAttribute('aria-controls'));
      if (panel) panel.hidden = !on;
    });
  }
  tabs.forEach(function (t) {
    t.addEventListener('click', function () { show(t.dataset.brand); });
    t.addEventListener('keydown', function (ev) {
      if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); show(t.dataset.brand); }
    });
  });
})();
