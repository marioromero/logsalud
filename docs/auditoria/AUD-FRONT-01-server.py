from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
from urllib.parse import urlsplit


class Preview(SimpleHTTPRequestHandler):
    def do_GET(self):
        if urlsplit(self.path).path == "/preview":
            page = json.dumps(dict(component="Identity/Preview", props={}, url=self.path,
                                   version=None, clearHistory=False, encryptHistory=False)).replace("<", "\\u003c")
            body = (f'<!doctype html><html><head><meta charset="utf-8">'
                    f'<link rel="stylesheet" href="/build/app.css">'
                    f'<script type="module" src="/build/app.js"></script></head><body>'
                    f'<script data-page="app" type="application/json">{page}</script>'
                    f'<div id="app"></div></body></html>').encode()
            self.send_response(200)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.end_headers()
            self.wfile.write(body)
        else:
            super().do_GET()


ThreadingHTTPServer(("127.0.0.1", 8125), partial(Preview, directory="public")).serve_forever()
