"""Run with python docs/park_preview.py and open http://127.0.0.1:18056/.

Seven simulated Chapter 1 seats share this process's park. Restart to reset.
This local preview has no connection to the school application or its data.
"""
import argparse
from http.cookies import SimpleCookie, CookieError
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
import re
import secrets
from threading import Lock


PAGE = Path(__file__).with_name("class-park.html")
OBJECTS = frozenset(("bench", "flowers", "kite", "cherry", "lights",
                     "picnic", "boat", "books", "swing", "tent"))
MAX_BODY = 256


class Park(ThreadingHTTPServer):
    def __init__(self, port=18056):
        self.lock = Lock()
        self.revision = 0
        self.entries = [(1, "bench", None), (2, "flowers", None)]
        super().__init__(("127.0.0.1", port), Handler)
        self.host = f"127.0.0.1:{self.server_port}"
        self.cookie = f"park_preview_{self.server_port}"

    def handle_error(self, request, client_address):
        pass  # No connection or request logging.

    def can_undo(self, owner):
        return bool(owner and self.entries[-1][2] == owner)

    def change(self, path, payload, owner):
        if payload["revision"] != self.revision:
            return 409, owner
        if path == "/undo":
            if not self.can_undo(owner):
                return 409, owner
            self.entries.pop()
        else:
            seat, kind = payload["seat"], payload["object"]
            if any(s == seat or k == kind for s, k, _ in self.entries):
                return 409, owner
            # Issue a fresh opaque cookie unless this browser already owns an entry.
            if not owner or not any(o == owner for _, _, o in self.entries):
                owner = secrets.token_urlsafe(32)
            self.entries.append((seat, kind, owner))
        self.revision += 1
        return 200, owner


def unique_keys(pairs):
    data = dict(pairs)
    if len(data) != len(pairs):
        raise ValueError
    return data


class Handler(BaseHTTPRequestHandler):
    timeout = 5

    def log_message(self, *args):
        pass

    def allowed(self, write):
        if self.headers.get_all("Host") != [self.server.host]:
            return False
        origins = self.headers.get_all("Origin", [])
        if (origins or write) and origins != ["http://" + self.server.host]:
            return False
        site = self.headers.get_all("Sec-Fetch-Site", [])
        if site and site != ["same-origin"] and (write or site != ["none"]):
            return False
        return ("Transfer-Encoding" not in self.headers and "Content-Encoding" not in self.headers
                and "Expect" not in self.headers and self.requestline.split()[1] == self.path)

    def session(self):
        cookies = SimpleCookie()
        try:
            cookies.load(self.headers.get("Cookie", ""))
        except CookieError:
            return None
        cookie = cookies.get(self.server.cookie)
        if cookie and re.fullmatch(r"[A-Za-z0-9_-]{43}", cookie.value):
            return cookie.value
        return None

    def payload(self):
        lengths = self.headers.get_all("Content-Length", [])
        types = self.headers.get_all("Content-Type", [])
        if (len(lengths) != 1 or not re.fullmatch(r"[1-9][0-9]{0,2}", lengths[0])
                or int(lengths[0]) > MAX_BODY or len(types) != 1
                or not re.fullmatch(r"application/json(?:\s*;\s*charset=utf-8)?", types[0], re.I)):
            raise ValueError
        raw = self.rfile.read(int(lengths[0]))
        if len(raw) != int(lengths[0]):
            raise ValueError
        body = json.loads(raw.decode("utf-8"), object_pairs_hook=unique_keys)
        keys = {"revision"} if self.path == "/undo" else {"revision", "seat", "object"}
        if (not isinstance(body, dict) or set(body) != keys or type(body["revision"]) is not int
                or body["revision"] < 0):
            raise ValueError
        if self.path == "/add" and (
                type(body["seat"]) is not int or not 1 <= body["seat"] <= 7
                or not isinstance(body["object"], str) or body["object"] not in OBJECTS):
            raise ValueError
        return body

    def reply(self, status, data=b"", mime="application/json", cookie=None):
        self.close_connection = True
        self.send_response(status)
        self.send_header("Content-Type", mime)
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Connection", "close")
        self.send_header("Cache-Control", "private, no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("Content-Security-Policy", "default-src 'none'; connect-src 'self' blob:; "
                         "style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src data: blob:; "
                         "font-src data:; frame-ancestors 'none'; base-uri 'none'; form-action 'none'")
        if cookie:
            self.send_header("Set-Cookie", f"{self.server.cookie}={cookie}; Path=/; HttpOnly; SameSite=Strict")
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(data)

    def state(self, status=200, payload=None):
        park = self.server
        session = owner = self.session()
        with park.lock:
            if payload is not None:
                status, owner = park.change(self.path, payload, owner)
            data = json.dumps(dict(revision=park.revision, canUndo=park.can_undo(owner),
                                   items=[dict(seat=s, object=k) for s, k, _ in park.entries])).encode()
        self.reply(status, data, cookie=owner if owner != session else None)

    def do_GET(self):
        if not self.allowed(False) or self.headers.get_all("Content-Length", []) not in ([], ["0"]):
            return self.reply(403)
        if self.path == "/state":
            return self.state()
        if self.path in ("/", "/class-park.html") and PAGE.is_file() and not PAGE.is_symlink():
            return self.reply(200, PAGE.read_bytes(), "text/html; charset=utf-8")
        self.reply(405 if self.path in ("/add", "/undo") else 404)

    def do_POST(self):
        if not self.allowed(True):
            return self.reply(403)
        if self.path not in ("/add", "/undo"):
            return self.reply(405 if self.path in ("/", "/state", "/class-park.html") else 404)
        try:
            payload = self.payload()
        except (ValueError, TimeoutError):
            return self.state(400)
        self.state(payload=payload)

    def send_error(self, code, message=None, explain=None):
        # Never reflect arbitrary request targets, verbs or submitted text.
        self.reply(405 if code == 501 else code)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--port", type=int, default=18056)
    with Park(parser.parse_args().port) as server:
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
