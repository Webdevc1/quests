"""What Alcom can say to the quests. He sends one JSON line and reads one back."""
import difflib
import json
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import today            # noqa: E402

WORDS = {"a": 1, "an": 1, "another": 1, "one": 1, "two": 2, "three": 3, "four": 4, "five": 5}
ALSO = {"dsa": "dsa problems leetcode coding", "body": "workout exercise gym training", "build": "project work building", "voice": "recording content editing video"}


def find(said, qs):
    said = said.lower().strip()
    def fit(q):
        words = f"{q['name']} {ALSO.get(q['id'], '')}".lower()
        return sum(w in words.split() or w.rstrip("s") in words for w in said.split()) / max(1, len(said.split())) + difflib.SequenceMatcher(None, said, q["name"].lower()).ratio()
    best = max(qs, key=fit, default=None)
    return best if best and fit(best) >= 0.8 else None


def order(tool, a):
    qs = today.quests()
    if not qs:
        return False, "I don't see any quests yet. Open the game or the quests page once."
    if tool == "quests_left":
        left = [q for q in qs if not q["done"]]
        side = [e["title"] for e in today.side() if e["date"] <= today.date()]
        more = f" And {' and '.join(side[:2])}." if side else ""
        return True, ("All quests are done." if not left else f"{len(left)} left: " + ", ".join(f"{q['name']}, {q['got']:g} of {q['target']:g}" if q["got"] else q["name"] for q in left) + ".") + more
    if tool == "quest_progress":
        q = find(a.get("quest", ""), qs)
        if not q:
            return False, f"I don't know a quest called {a.get('quest', '')}."
        n = str(a.get("amount") or "done").lower()
        n = WORDS.get(n) or (int(n) if re.fullmatch(r"\d{1,5}", n) else q["target"] - q["got"])
        if n <= 0:
            return True, f"{q['name']} is done already."
        today.add(q["id"], n)
        got, open_ = q["got"] + n, sum(not x["done"] for x in today.quests())
        return True, f"{q['name']}: {'cleared' if got >= q['target'] else f'{got:g} of {q_t(q)}'}. " + ("That was the last one!" if not open_ else f"{open_} left.")
    if tool == "side_quest":
        day = {"tomorrow": today.date(1)}.get(str(a.get("day", "")).lower()) or (a["day"] if re.fullmatch(r"\d{4}-\d\d-\d\d", str(a.get("day", ""))) else today.date())
        t = a["time"] if re.fullmatch(r"[012]?\d:[0-5]\d", str(a.get("time", ""))) else ""
        today.add_side(a["title"].strip().capitalize(), day, t)
        return True, f"Side quest added for {'today' if day == today.date() else 'tomorrow' if day == today.date(1) else day}: {a['title'].strip()}."
    raise ValueError(tool)


def q_t(q):
    return f"{q['target']:g}"


if __name__ == "__main__":
    m = json.loads(sys.stdin.readline())
    try:
        ok, say = order(m["tool"], m.get("args") or {})
    except Exception as e:
        ok, say = False, f"The quests had a problem: {e}"
    print(json.dumps({"ok": ok, "say": say, "result": say, "proof": "yes" if ok else "no"}))
