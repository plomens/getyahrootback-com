(function () {
  var state = {};
  var steps = document.querySelectorAll(".wiz-step");
  var result = document.getElementById("wiz-result");
  var out = document.getElementById("wiz-out");
  if (!steps.length || !result || !out) return;
  function show(n) { steps.forEach(function (s) { s.hidden = (s.dataset.step !== String(n)); }); }
  function recommend() {
    var u = state.q1 === "unlocked";
    var pc = state.q2 === "pc";
    var a13 = state.q3 === "a13";
    var a12 = state.q3 === "a12";
    var html = "";
    if (state.q1 === "unsure") {
      html = '<p class="muted">Start with <a href="/devices/plug-in/">Plug in &amp; identify</a> to confirm your bootloader state, then come back.</p>';
    } else if (!u) {
      html = '<p class="muted"><strong>No permanent root without an unlock.</strong> Options: (1) a <a href="/root-payloads/">per-boot root</a> that lasts until reboot, (2) <a href="/methods/temp-root/">temporary root</a>, or (3) accept no root. Read <a href="/methods/">the methods page</a> and your <a href="/devices/">device page</a>.</p>';
    } else if (!pc) {
      html = '<p class="muted"><strong>Phone-only root is limited.</strong> Most methods need a PC. If you can borrow one: <a href="/methods/magisk/">Magisk</a> (Android 11+) or <a href="/methods/kernelsu/">KernelSU</a> (Android 12+). Otherwise <a href="/methods/temp-root/">temporary root</a>.</p>';
    } else if (a13 || a12) {
      html = '<p class="muted"><strong>Recommended: KernelSU or APatch</strong> (Android 12+). KernelSU needs a GKI kernel; APatch works on non-GKI. <a href="/methods/kernelsu/">KernelSU &rarr;</a> &middot; <a href="/methods/apatch/">APatch &rarr;</a>. <strong>Magisk</strong> is the safe fallback: <a href="/methods/magisk/">Magisk &rarr;</a>.</p>';
    } else {
      html = '<p class="muted"><strong>Recommended: Magisk.</strong> Works on Android 11 and older, most documented. <a href="/methods/magisk/">Magisk &rarr;</a>. Also consider <a href="/root-payloads/">per-boot payloads</a>.</p>';
    }
    out.innerHTML = html;
    result.hidden = false;
    window.scrollTo({ top: result.offsetTop - 20, behavior: "smooth" });
  }
  document.querySelectorAll(".wiz-opts button").forEach(function (btn) {
    btn.addEventListener("click", function () {
      var step = btn.closest(".wiz-step");
      var n = parseInt(step.dataset.step, 10);
      if (n === 1) state.q1 = btn.dataset.answer;
      if (n === 2) state.q2 = btn.dataset.answer;
      if (n === 3) state.q3 = btn.dataset.answer;
      step.querySelectorAll("button").forEach(function (b) { b.classList.remove("active"); });
      btn.classList.add("active");
      if (n < 3) show(n + 1); else recommend();
    });
  });
  show(1);
})();
