#!/usr/bin/env python3
"""
Local HTTP Server for 3-D Chess — Royal Arena
Serves ./public on http://localhost:8765 (or PORT env var) and exposes /RULES.md from the project root.
"""

import http.server
import mimetypes
import os
import socketserver
import sys
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent
PUBLIC_DIR = ROOT_DIR / "public"
RULES_FILE = ROOT_DIR / "RULES.md"
PORT = int(os.environ.get("PORT", "8765"))
HOST = os.environ.get("HOST", "0.0.0.0")

# Ensure clean ESM / WASM / Markdown MIME types across platforms
mimetypes.add_type("application/javascript", ".js")
mimetypes.add_type("application/javascript", ".mjs")
mimetypes.add_type("application/wasm", ".wasm")
mimetypes.add_type("text/markdown; charset=utf-8", ".md")


class ChessHandler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(PUBLIC_DIR), **kwargs)

    def end_headers(self):
        # Disable stale caching during local play/dev
        self.send_header("Cache-Control", "no-cache")
        super().end_headers()

    def do_GET(self):
        if self.path.split("?", 1)[0] == "/RULES.md" and RULES_FILE.exists():
            data = RULES_FILE.read_bytes()
            self.send_response(200)
            self.send_header("Content-Type", "text/markdown; charset=utf-8")
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)
            return
        super().do_GET()

    def log_message(self, fmt, *args):
        sys.stdout.write("[3D-Chess] " + (fmt % args) + "\n")
        sys.stdout.flush()


class ReusableTCPServer(socketserver.ThreadingMixIn, socketserver.TCPServer):
    allow_reuse_address = True
    daemon_threads = True


def main():
    with ReusableTCPServer((HOST, PORT), ChessHandler) as httpd:
        print(f"3-D Chess Royal Arena running at http://localhost:{PORT}", flush=True)
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            print("\nShutting down 3-D Chess server.", flush=True)


if __name__ == "__main__":
    main()
