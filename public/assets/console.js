// Unbolt lab console — small, same-origin, no dependencies.
(function () {
  "use strict";
  var term = document.querySelector(".term");
  var input = document.getElementById("term-input");
  var log = document.getElementById("term-log");
  var consoleBox = document.getElementById("term-console");
  if (!term || !input || !log || !consoleBox) return;

  consoleBox.hidden = false;
  var history = [];
  var cursor = -1;

  function line(text, cls) {
    var el = document.createElement("div");
    el.className = "term-log-line " + (cls || "out");
    el.textContent = text;
    log.appendChild(el);
    log.scrollTop = log.scrollHeight;
  }

  function run(raw) {
    var command = raw.trim().toLowerCase();
    if (!command) return;
    history.push(command);
    cursor = history.length;
    line("$ " + raw.trim(), "cmd");
    switch (command) {
      case "help":
        line("status · devices · root · tips · security · downloads · whoami · clear", "out");
        line("open <page> — devices, downloads, root, tips, security", "out");
        break;
      case "status":
        line("SM-F956B · bit 4 · bootloader locked · temp root per boot", "ok");
        line("https://www.getyahrootback.com/status/", "out");
        break;
      case "devices":
        line("279 device pages · 25 officially verified · 254 stubs", "ok");
        line("https://www.getyahrootback.com/devices/", "out");
        break;
      case "root":
        line("locked bit-4 Fold 6 · KernelSU-Next late-load · no flash", "ok");
        line("https://www.getyahrootback.com/root-tips/", "out");
        break;
      case "tips":
        line("Zygisk Next + LSPosed field guide", "ok");
        line("https://www.getyahrootback.com/root-tips/", "out");
        break;
      case "security":
        line("DNSSEC validated · TLS 1.2+ · Cloudflare Access · managed WAF", "ok");
        line("https://www.getyahrootback.com/security/", "out");
        break;
      case "downloads":
        line("APKs, debs and Windows exes with SHA-256", "ok");
        line("https://www.getyahrootback.com/downloads/", "out");
        break;
      case "whoami":
        line("unbolt@lab", "ok");
        break;
      case "clear":
        log.textContent = "";
        break;
      case "sudo":
        line("root is per boot. try `status`.", "bad");
        break;
      default:
        if (command.indexOf("open ") === 0) {
          var page = command.slice(5).trim();
          var pages = {
            devices: "/devices/", downloads: "/downloads/", root: "/root-tips/",
            tips: "/root-tips/", security: "/security/", status: "/status/",
            methods: "/methods/", home: "/"
          };
          if (pages[page]) {
            line("opening " + pages[page], "ok");
            window.location.href = pages[page];
            return;
          }
        }
        line("unknown command — try `help`.", "bad");
    }
  }

  input.addEventListener("keydown", function (event) {
    if (event.key === "Enter") {
      event.preventDefault();
      run(input.value);
      input.value = "";
      if (navigator.vibrate && window.matchMedia("(prefers-reduced-motion: no-preference)").matches) {
        navigator.vibrate(8);
      }
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      if (cursor > 0) input.value = history[--cursor];
    } else if (event.key === "ArrowDown") {
      event.preventDefault();
      if (cursor < history.length - 1) input.value = history[++cursor];
      else { cursor = history.length; input.value = ""; }
    }
  });

  term.addEventListener("click", function (event) {
    if (event.target.closest("a, button")) return;
    input.focus();
  });
})();
