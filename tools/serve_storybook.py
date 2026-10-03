"""Serve the built Storybook with no-cache headers.

`python3 -m http.server` sends only Last-Modified, so browsers heuristically
cache Storybook's index.json and can keep serving a story list from a previous
build. That makes a freshly added story ("couldn't find story matching ...")
even though the rebuild is on disk. These headers force revalidation.

Run:  python3 tools/serve_storybook.py [port] [directory]
Defaults: port 6100, directory `storybook-static/`.
"""

import http.server
import os
import socketserver
import sys

PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 6100
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DIRECTORY = sys.argv[2] if len(sys.argv) > 2 else os.path.join(ROOT, "storybook-static")


class NoCacheHandler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=DIRECTORY, **kwargs)

    def end_headers(self):
        self.send_header("Cache-Control", "no-cache, no-store, must-revalidate")
        self.send_header("Pragma", "no-cache")
        self.send_header("Expires", "0")
        super().end_headers()


class ReusableServer(socketserver.ThreadingTCPServer):
    allow_reuse_address = True


with ReusableServer(("0.0.0.0", PORT), NoCacheHandler) as httpd:
    print(f"serving {DIRECTORY} on http://0.0.0.0:{PORT}/ (no-cache)")
    httpd.serve_forever()