"""The hub: a small server on the laptop that every device talks to. It keeps the joined copy of everyone's quests.

It only listens on this laptop. The phone reaches it through Tailscale, which brings the encryption and a real https address.
"""
from __future__ import annotations

import hashlib
import hmac
import json
import os
import re
import secrets
import sqlite3
import sys
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from crdt import STAMP, join, read, time_of     # noqa: E402

PORT = int(os.environ.get("QUESTS_PORT", 8787))
PLANNER = HERE.parent / "day-planner"                               # adds the Plan tab when it's there
RULES = HERE.parent / "abyssal-system/game/src/core/rules.js"       # the game's own rules, so phone and laptop always count the same
PATH = re.compile(r"(w/[a-zA-Z]{1,20}(/\d{1,2})?|q/[\w-]{1,40}|e/[\w-]{1,40}(/done)?|d/\d{4}-\d\d-\d\d/[qnv]/[\w-]{1,40}|board|p/\d{4}-\d\d-\d\d/(plan|now)|l/[\w-]{1,40})")
COUNTER = re.compile(r"w/spent|d/[^/]+/n/.+")
FUTURE = 60_000                 # a stamp this far ahead of the hub's clock (in ms) is sent back
PAGE = {"": "index.html", "app.js": "app.js", "crdt.js": "crdt.js", "model.js": "model.js", "style.css": "style.css", "sw.js": "sw.js", "manifest.webmanifest": "manifest.webmanifest",
        "icon-192.png": "icon-192.png", "icon-512.png": "icon-512.png", "setup": "setup.html", "setup.js": "setup.js"}
PLAN_FILES = ("planner.js", "plan.js", "learn.js", "words.js")
TYPES = {".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".png": "image/png", ".webmanifest": "application/manifest+json"}


def home() -> Path:
    p = Path(os.environ.get("QUESTS_HOME") or Path(os.environ.get("LOCALAPPDATA", Path.home() / ".local/share")) / "The5Seas/quests")
    p.mkdir(parents=True, exist_ok=True)
    return p


class No(Exception):
    def __init__(self, code, text):
        super().__init__(text)
        self.code = code


def mark(key):
    return hashlib.sha256(key.encode()).hexdigest()


class Hub:
    def __init__(self, folder=None):
        self.folder, self.lock, self.codes, self.wrong = Path(folder or home()), threading.RLock(), {}, []
        self.db = sqlite3.connect(self.folder / "quests.db", timeout=20, isolation_level=None, check_same_thread=False)
        self.db.executescript("""
            PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL;
            CREATE TABLE IF NOT EXISTS person(id TEXT PRIMARY KEY, name TEXT, added REAL);
            CREATE TABLE IF NOT EXISTS device(id TEXT PRIMARY KEY, person TEXT, name TEXT, key TEXT UNIQUE, added REAL, seen REAL);
            CREATE TABLE IF NOT EXISTS cell(person TEXT, path TEXT, body TEXT, n INTEGER, PRIMARY KEY(person, path));
            CREATE INDEX IF NOT EXISTS newer ON cell(n);""")

    # ---------- people and devices ----------
    def person(self, name, id=None):
        id = id or secrets.token_hex(4)
        with self.lock:
            self.db.execute("INSERT OR IGNORE INTO person VALUES(?,?,?)", (id, name.strip()[:40] or "Warden", time.time()))
        return id

    def people(self):
        with self.lock:
            return [{"id": i, "name": n, "devices": [{"id": d, "name": dn, "seen": s} for d, dn, s in self.db.execute("SELECT id, name, seen FROM device WHERE person=? ORDER BY added", (i,))]}
                    for i, n in self.db.execute("SELECT id, name FROM person ORDER BY added")]

    def new_device(self, person, name):
        """A device gets a key of its own. The hub only keeps the key's fingerprint."""
        key, id = secrets.token_urlsafe(32), secrets.token_hex(4)
        with self.lock:
            self.db.execute("INSERT INTO device VALUES(?,?,?,?,?,?)", (id, person, name[:40], mark(key), time.time(), 0))
        return {"device": id, "key": key, "person": person}

    def forget_device(self, id):
        with self.lock:
            self.db.execute("DELETE FROM device WHERE id=?", (id,))

    def who(self, key):
        with self.lock:
            r = self.db.execute("SELECT id, person FROM device WHERE key=?", (mark(key),)).fetchone()
            if not r:
                raise No(401, "This device isn't connected any more. Scan the code again.")
            self.db.execute("UPDATE device SET seen=? WHERE id=?", (time.time(), r[0]))
        return r

    def code(self, person):
        """What's in the QR code. Works once, for ten minutes."""
        c = secrets.token_hex(8)
        with self.lock:
            self.codes = {k: v for k, v in self.codes.items() if v[1] > time.time()}
            self.codes[c] = (person, time.time() + 600)
        return c

    def pair(self, code, name):
        with self.lock:
            now = time.time()
            self.wrong = [t for t in self.wrong if now - t < 600]
            if len(self.wrong) >= 10:
                raise No(429, "Too many wrong codes. Try again in ten minutes.")
            person, until = self.codes.pop(str(code), (None, 0))
            if until < now:
                self.wrong.append(now)
                raise No(403, "That code is used up or too old. Make a new one on the laptop.")
        return self.new_device(person, name or "Phone")

    # ---------- the joined copy ----------
    def cells(self, person, start="") -> dict:
        with self.lock:
            return {p: json.loads(b) for p, b in self.db.execute("SELECT path, body FROM cell WHERE person=? AND path>=? AND path<?", (person, start, start + "\uffff"))}

    @staticmethod
    def check(path, cell, device, mine):
        """What comes from the internet is checked piece by piece. A device may only raise its own counters."""
        if not PATH.fullmatch(path) or not isinstance(cell, dict):
            raise No(400, f"not a cell: {path[:60]}")
        if COUNTER.fullmatch(path):
            c = cell.get("c")
            if not isinstance(c, dict) or len(c) > 60 or not all(isinstance(v, list) and len(v) == 2 and all(isinstance(x, (int, float)) and 0 <= x < 1e9 for x in v) for v in c.values()):
                raise No(400, f"not a counter: {path}")
            known = (mine or {}).get("c", {})
            return {"c": {d: v for d, v in c.items() if d == device or (d in known and v[0] <= known[d][0] and v[1] <= known[d][1])}}
        if set(cell) != {"v", "t"} or not isinstance(cell["t"], str) or not STAMP.fullmatch(cell["t"]) or len(json.dumps(cell["v"])) > 8000:
            raise No(400, f"not a value: {path}")
        return cell

    def _cell(self, person, path):
        r = self.db.execute("SELECT body FROM cell WHERE person=? AND path=?", (person, path)).fetchone()
        return json.loads(r[0]) if r else None

    def _put(self, person, device, path, theirs):
        mine = self._cell(person, path)
        new = join(mine, self.check(path, theirs, device, mine))
        if new != mine:
            n = self.db.execute("SELECT COALESCE(MAX(n), 0) + 1 FROM cell").fetchone()[0]
            self.db.execute("INSERT OR REPLACE INTO cell VALUES(?,?,?,?)", (person, path, json.dumps(new, ensure_ascii=False), n))

    def sync(self, person, device, since, cells):
        now = int(time.time() * 1000)
        late = [p for p, c in cells.items() if isinstance(c, dict) and isinstance(c.get("t"), str) and STAMP.fullmatch(c["t"]) and time_of(c["t"]) > now + FUTURE]
        if late:            # a phone whose clock is a year ahead would win every time, so its stamps are not taken
            return {"time": now, "retime": late, "cells": {}, "now": since}
        with self.lock:
            self.db.execute("BEGIN IMMEDIATE")
            try:
                for path, theirs in cells.items():
                    self._put(person, device, path, theirs)
                rows = self.db.execute("SELECT person, path, body, n FROM cell WHERE n>? AND (person=? OR path='board') ORDER BY n LIMIT 2001", (since, person)).fetchall()
                self.db.execute("COMMIT")
            except BaseException:
                self.db.execute("ROLLBACK")
                raise
        more, rows = len(rows) > 2000, rows[:2000]
        family = {}
        if any(r[1] == "board" for r in rows) or not since:
            with self.lock:
                family = {i: {"name": name, **(json.loads(b)["v"] or {})} for i, name, b in self.db.execute("SELECT person.id, person.name, cell.body FROM person JOIN cell ON cell.person=person.id AND cell.path='board'")}
        return {"time": now, "cells": {p: json.loads(b) for i, p, b, _ in rows if i == person}, "now": rows[-1][3] if rows else since, "more": more, **({"family": family} if family else {})}

    def write(self, person, device, changes, clock):
        """For Alcom, Claude and the planner on this laptop: {path: value} or {path: {"add": n}} for counters.
        They share one name, so reading the old number and writing the new one must happen in one go."""
        with self.lock:
            self.db.execute("BEGIN IMMEDIATE")
            try:
                for path, v in changes.items():
                    mine = self._cell(person, path)
                    if COUNTER.fullmatch(path):
                        up, down = (mine or {"c": {}})["c"].get(device, [0, 0])
                        self._put(person, device, path, {"c": {device: [up + max(v["add"], 0), down + max(-v["add"], 0)]}})
                    else:
                        self._put(person, device, path, {"v": v, "t": clock.stamp(mine["t"] if mine else "")})
                self.db.execute("COMMIT")
            except BaseException:
                self.db.execute("ROLLBACK")
                raise


def local_keys(hub):
    """Keys for programs on this laptop, in a file that only this Windows user can read."""
    f = hub.folder / "this-laptop.json"
    try:
        k = json.loads(f.read_text())
        hub.who(k["game"]["key"]), hub.who(k["helper"]["key"])
        if "planner" not in k:
            k["planner"] = hub.new_device("me", "Day planner for Alcom")
            f.write_text(json.dumps(k, indent=1))
        return k
    except (OSError, ValueError, KeyError, No):
        me = hub.person(os.environ.get("QUESTS_NAME", "Daksh"), "me")
        k = {"url": f"http://127.0.0.1:{PORT}", "setup": secrets.token_urlsafe(24), "game": hub.new_device(me, "Game on the laptop"), "helper": hub.new_device(me, "Alcom and Claude"), "planner": hub.new_device(me, "Day planner for Alcom")}
        f.write_text(json.dumps(k, indent=1))
        return k


class Web(BaseHTTPRequestHandler):
    hub: Hub = None
    keys: dict = {}
    protocol_version = "HTTP/1.1"
    timeout = 30

    def log_message(self, *a):
        pass

    def answer(self, code, body=b"", kind="application/json", **head):
        self.send_response(code)
        for k, v in {"Content-Type": kind, "Content-Length": str(len(body)), "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer", "Cache-Control": "no-cache",
                     "Content-Security-Policy": "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'none'", **head}.items():
            self.send_header(k, v)
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(body)

    def known_name(self):
        """Another website must not be able to point its own name at this server and talk to it from your browser."""
        host = (self.headers.get("Host") or "").rsplit(":", 1)[0].lower()
        return host in ("127.0.0.1", "localhost") or host.endswith(".ts.net")

    def do_HEAD(self):
        self.do_GET()

    def do_GET(self):
        name = self.path.split("?")[0].strip("/")
        if not self.known_name():
            return self.answer(421, b"wrong address", "text/plain")
        if name == "rules.js":
            f = RULES if RULES.exists() else HERE / "page/rules.js"
        elif name in PAGE:
            f = HERE / "page" / PAGE[name]
        elif name in PLAN_FILES and (PLANNER / name).exists():
            f = PLANNER / name
        else:
            return self.answer(404, b"not here", "text/plain")
        body = f.read_bytes()
        if name == "sw.js":
            extra = [p for p in PLAN_FILES if (PLANNER / p).exists()]
            files = [HERE / "page" / p for p in sorted(PAGE.values()) if not p.startswith("setup")] + [RULES if RULES.exists() else HERE / "page/rules.js"] + [PLANNER / p for p in extra]
            body = body.replace(b"VERSION", hashlib.sha256(b"".join(f.read_bytes() for f in files)).hexdigest()[:12].encode())
            body = body.replace(b"/* PLUS */", b"".join(b", '%s'" % p.encode() for p in extra))
        self.answer(200, body, TYPES[f.suffix])

    def do_POST(self):
        try:
            n = int(self.headers.get("Content-Length") or 0)
            if n > 2_000_000:
                self.close_connection = True
                raise No(413, "too big")
            body = self.rfile.read(n)
            if not self.known_name():
                raise No(421, "wrong address")
            try:
                m = json.loads(body or b"{}")
            except ValueError:
                raise No(400, "not JSON")
            if not isinstance(m, dict):
                raise No(400, "not an object")
            self.answer(200, json.dumps(self.do(self.path.strip("/"), m), ensure_ascii=False).encode())
        except No as e:
            self.answer(e.code, json.dumps({"error": str(e)}).encode())
        except (ConnectionError, TimeoutError):
            self.close_connection = True

    def do(self, what, m):
        hub = self.hub
        if what == "pair":
            return hub.pair(m.get("code", ""), str(m.get("name", "")))
        key = (self.headers.get("Authorization") or "").removeprefix("Bearer ")
        if what == "sync":
            device, person = hub.who(key)
            cells, since = m.get("cells", {}), m.get("since", 0)
            if not isinstance(cells, dict) or len(cells) > 500 or not isinstance(since, int):
                raise No(400, "bad request")
            return hub.sync(person, device, since, cells)
        if what.startswith("setup/"):
            if not hmac.compare_digest(key, self.keys["setup"]):
                raise No(403, "Open this page with run.bat")
            import phone
            if what == "setup/look":
                return {"people": hub.people(), **phone.address()}
            if what == "setup/person":
                return {"id": hub.person(str(m.get("name", "")))}
            if what == "setup/forget":
                hub.forget_device(str(m.get("device", "")))
                return {}
            if what == "setup/code":
                a = phone.address()
                url = f"{a['url']}/#pair={hub.code(str(m['person']))}"
                if m.get("here"):
                    return {"url": url}
                return {"url": url, "qr": phone.qr(url), "offline": a["url"].startswith("https")}
        raise No(404, "not here")


def serve(port=PORT, folder=None):
    Web.hub = Hub(folder)
    Web.keys = local_keys(Web.hub)
    s = ThreadingHTTPServer(("127.0.0.1", port), Web)
    s.daemon_threads = True
    return s


if __name__ == "__main__":
    import win
    if not win.first_copy("QuestsHub"):
        sys.exit()
    win.first_copy("QuestsStop")
    server = serve()
    threading.Thread(target=server.serve_forever, daemon=True).start()
    while not win.called("QuestsStop"):
        time.sleep(1)
