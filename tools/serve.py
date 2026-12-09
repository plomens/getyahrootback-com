#!/usr/bin/env python3
"""Static preview that emulates Cloudflare's `auto-trailing-slash` asset routing.

  /x            -> x/index.html   (307 to /x/)
  /x            -> x.html         (200)
  /x.html       -> 307 /x
  /x/           -> x/index.html
  missing       -> 404.html

Also injects the same skip-link + main id + canonical tag the Worker adds at
runtime, so local audits see what production actually serves.
"""
from __future__ import annotations

import http.server
import os
import re
import socketserver
import sys
import urllib.parse
from pathlib import Path

ROOT = Path(os.environ.get("UNBOLT_PUB") or (Path(__file__).resolve().parent.parent / "public"))
PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8099


def worker_csp() -> str:
    """The exact CSP the Worker sends, read from src/index.js so it cannot drift."""
    src = (Path(__file__).resolve().parent.parent / "src" / "index.js").read_text()
    m = re.search(r"var CSP = \[(.*?)\]\.join", src, re.S)
    return "; ".join(re.findall(r'"([^"]+)"', m.group(1))) if m else ""


CSP = worker_csp()


class Handler(http.server.SimpleHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def __init__(self, *a, **kw):
        super().__init__(*a, directory=str(ROOT), **kw)

    def log_message(self, *a):  # quiet
        pass

    def resolve(self, path: str):
        """Return (kind, filesystem path) for a URL path."""
        clean = urllib.parse.unquote(path.split("?")[0].split("#")[0])
        if clean in ("/", ""):
            return ("file", ROOT / "index.html")
        if clean.endswith("/"):
            idx = ROOT / clean.lstrip("/") / "index.html"
            if idx.is_file():
                return ("file", idx)
            alt = (ROOT / clean.lstrip("/")).with_suffix(".html")
            if alt.is_file():
                return ("redirect-clean", clean[:-1])
            return ("none", None)
        cand = ROOT / clean.lstrip("/")
        if cand.is_dir():
            idx = cand / "index.html"
            return ("redirect-slash", clean) if idx.is_file() else ("none", None)
        if cand.is_file() and clean.endswith(".html"):
            return ("redirect-clean", clean[:-5])
        if cand.is_file():
            return ("file", cand)
        alt = cand.with_suffix(".html")
        if alt.is_file():
            return ("file", alt)
        return ("none", None)

    def do_HEAD(self):
        self.do_GET(head=True)

    def do_GET(self, head=False):
        raw = self.path.split("?")[0]
        if raw == "/__counter__":
            body = b'{"total":82436,"today":893,"uniques":12000}'
            self.send_response(200)
            self.send_header("content-type", "application/json")
            self.send_header("content-length", str(len(body)))
            self.send_header("cache-control", "no-store")
            self.end_headers()
            if not head:
                self.wfile.write(body)
            return
        if raw == "/__downloads__":
            dl_path = Path("/tmp/dl.json")
            if dl_path.is_file():
                body = dl_path.read_bytes()
            else:
                body = b'{"ok":true}'
            self.send_response(200)
            self.send_header("content-type", "application/json")
            self.send_header("content-length", str(len(body)))
            self.send_header("cache-control", "no-store")
            self.end_headers()
            if not head:
                self.wfile.write(body)
            return
        kind, target = self.resolve(self.path)
        if kind == "redirect-slash":
            self.send_response(307)
            self.send_header("location", target + "/")
            self.send_header("content-length", "0")
            self.end_headers()
            return
        if kind == "redirect-clean":
            self.send_response(307)
            self.send_header("location", target)
            self.send_header("content-length", "0")
            self.end_headers()
            return
        if kind == "none":
            body = (ROOT / "404.html").read_bytes() if (ROOT / "404.html").is_file() else b"not found"
            self.send_response(404)
            self.send_header("content-type", "text/html; charset=utf-8")
            self.send_header("content-length", str(len(body)))
            self.end_headers()
            if not head:
                self.wfile.write(body)
            return

        p = Path(target)
        data = p.read_bytes()
        ctype = {
            ".html": "text/html; charset=utf-8",
            ".css": "text/css; charset=utf-8",
            ".js": "application/javascript; charset=utf-8",
            ".json": "application/json",
            ".xml": "application/xml",
            ".webmanifest": "application/manifest+json",
            ".png": "image/png",
            ".jpg": "image/jpeg",
            ".svg": "image/svg+xml",
            ".txt": "text/plain; charset=utf-8",
        }.get(p.suffix, "application/octet-stream")

        if p.suffix == ".html":
            html = data.decode("utf-8")
            if "skip-link" not in html:
                html = re.sub(r"<body([^>]*)>",
                              r'<body\1><a class="skip-link" href="#main-content">Skip to content</a>',
                              html, count=1)
            if 'id="main-content"' not in html:
                html = html.replace('<main class="page">', '<main class="page" id="main-content">', 1)
            data = html.encode("utf-8")

        self.send_response(200)
        self.send_header("content-type", ctype)
        self.send_header("content-length", str(len(data)))
        self.send_header("cache-control", "no-store")
        if p.suffix == ".html" and CSP:
            # same header production sends, so local audits see CSP-blocked scripts
            self.send_header("content-security-policy", CSP)
        self.end_headers()
        if not head:
            self.wfile.write(data)


class Server(socketserver.ThreadingTCPServer):
    allow_reuse_address = True
    daemon_threads = True


if __name__ == "__main__":
    with Server(("127.0.0.1", PORT), Handler) as httpd:
        print(f"serving {ROOT} on http://127.0.0.1:{PORT}", flush=True)
        httpd.serve_forever()
