"""Today's quests in plain Python, for Alcom, Claude and the day planner."""
import datetime
import time

import hub as H
from crdt import Clock, read

_hub = None


def hub():
    global _hub
    if _hub is None:
        _hub = H.Hub()
        _hub.keys = H.local_keys(_hub)
        _hub.clock = Clock(_hub.keys["helper"]["device"])
    return _hub


def date(offset=0):
    return (datetime.date.today() + datetime.timedelta(days=offset)).isoformat()


def write(changes):
    h = hub()
    return h.write("me", h.keys["helper"]["device"], changes, h.clock)


def quests(day=None):
    """[{id, name, target, unit, got, done}] in the order you gave them."""
    day, h = day or date(), hub()
    now = h.cells("me", f"d/{day}/")
    snap = {p.split("/")[-1]: read(c) for p, c in now.items() if p.startswith(f"d/{day}/q/") and read(c)}
    qs = snap or {p[2:]: read(c) for p, c in h.cells("me", "q/").items() if read(c)}
    dives = [read(c) for p, c in now.items() if p.startswith(f"d/{day}/v/") and read(c)]
    out = []
    for id, q in sorted(qs.items(), key=lambda x: x[1].get("at", 0)):
        got = max(0, read(now.get(f"d/{day}/n/{id}")) or 0) + sum(v.get("min", 0) for v in dives if v.get("qid") == id and v.get("status", "passed") == "passed")
        out.append({"id": id, "name": q["name"], "target": q["target"], "unit": q["unit"], "got": got, "done": got >= q["target"]})
    return out


def add(quest, n):
    """n more on today's quest. Makes today's list first if no device has done it yet."""
    day, h = date(), hub()
    have = h.cells("me", f"d/{day}/q/")
    changes = {} if have else {f"d/{day}/q/{p[2:]}": read(c) for p, c in h.cells("me", "q/").items() if read(c)}
    write({**changes, f"d/{day}/n/{quest}": {"add": n}})


def side(done=False):
    """Side quests: [{id, title, date, time, minutes}]"""
    cells = hub().cells("me", "e/")
    out = [{"id": p[2:], **read(c)} for p, c in cells.items() if p.count("/") == 1 and read(c) and bool(read(cells.get(p + "/done"))) == done]
    return sorted(out, key=lambda e: (e.get("date", ""), e.get("time") or "99"))


def add_side(title, day=None, clock="", minutes=0):
    id = f"s{int(time.time() * 1000):x}"
    write({f"e/{id}": {"title": title[:80], "date": day or date(), "time": clock, "minutes": minutes}, f"e/{id}/done": False})
    return id


def tick(id):
    write({f"e/{id}/done": True})
