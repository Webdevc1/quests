"""The same merging as page/crdt.js, for the hub. tests/ checks that both always agree.

A cell is {"v": value, "t": stamp}, where the latest writing wins, or {"c": {device: [plus, minus]}}, a counter."""
import re
import time

DIGITS = "0123456789abcdefghijklmnopqrstuvwxyz"
STAMP = re.compile(r"[0-9a-z]{9}-[0-9a-z]{4}-[0-9a-z]{4,16}")


def base36(n, width):
    out = ""
    while n:
        n, r = divmod(n, 36)
        out = DIGITS[r] + out
    return out.rjust(width, "0")


def stamp_of(ms, n, device):
    return f"{base36(ms, 9)}-{base36(n, 4)}-{device}"


def time_of(stamp):
    return int(stamp[:9], 36)


def join(a, b):
    if a is None or b is None:
        return b if a is None else a
    if "c" in a or "c" in b:
        if "c" not in a or "c" not in b:
            return b if "c" in b else a
        c = dict(a["c"])
        for d, (up, down) in b["c"].items():
            c[d] = [max(c[d][0], up), max(c[d][1], down)] if d in c else [up, down]
        return {"c": c}
    return b if b["t"] > a["t"] else a


def read(cell):
    return None if cell is None else sum(up - down for up, down in cell["c"].values()) if "c" in cell else cell["v"]


class Clock:
    def __init__(self, device):
        self.device, self.last = device, (0, 0)

    def stamp(self, seen=""):
        if seen:
            self.last = max(self.last, (time_of(seen), int(seen[10:14], 36)))
        ms = max(int(time.time() * 1000), self.last[0])
        self.last = (ms, self.last[1] + 1 if ms == self.last[0] else 0)
        return stamp_of(ms, self.last[1], self.device)
