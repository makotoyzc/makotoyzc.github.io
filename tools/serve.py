"""Local preview server that never lets the browser cache (so edits show on reload).
   python3 tools/serve.py 8770"""
import sys
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path


class NoCache(SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()


root = Path(__file__).resolve().parent.parent
ThreadingHTTPServer(("127.0.0.1", int(sys.argv[1])), partial(NoCache, directory=str(root))).serve_forever()
