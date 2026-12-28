"""What Claude can do with the quests. The hub in C:\\The_5_Seas\\hub offers these to the Claude app."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import today            # noqa: E402

ABOUT = "The user's daily quests and side quests, shared by his game, his phone and this laptop. Mark something as done only when he says it is done."
TOOLS = [
    {"name": "quests_today", "description": "Today's daily quests with progress, and the open side quests.", "inputSchema": {"type": "object", "properties": {}}, "annotations": {"readOnlyHint": True, "openWorldHint": False}},
    {"name": "quest_add_progress", "description": "Count progress on a daily quest of today.", "inputSchema": {"type": "object", "required": ["quest_id", "amount"], "properties": {"quest_id": {"type": "string"}, "amount": {"type": "number", "description": "How much more, in the quest's unit. Below zero takes back"}}},
     "annotations": {"readOnlyHint": False, "destructiveHint": False, "openWorldHint": False}},
    {"name": "side_quest_add", "description": "Add something to do on a day.", "inputSchema": {"type": "object", "required": ["title"], "properties": {"title": {"type": "string"}, "date": {"type": "string", "description": "YYYY-MM-DD, today if left out"}, "time": {"type": "string", "description": "HH:MM"}, "minutes": {"type": "integer"}}},
     "annotations": {"readOnlyHint": False, "destructiveHint": False, "openWorldHint": False}},
    {"name": "side_quest_done", "description": "Tick a side quest off.", "inputSchema": {"type": "object", "required": ["id"], "properties": {"id": {"type": "string"}}}, "annotations": {"readOnlyHint": False, "destructiveHint": False, "openWorldHint": False}},
]


def quests_today():
    out = [f"{q['id']}: {q['name']}, {q['got']:g} of {q['target']:g} {q['unit']}{' (done)' if q['done'] else ''}" for q in today.quests()] or ["No quests yet."]
    return "\n".join(out + [f"side quest {e['id']}: {e['title']}, {e['date']} {e.get('time') or ''}".rstrip() for e in today.side()])


def quest_add_progress(quest_id, amount):
    if quest_id not in {q["id"] for q in today.quests()}:
        raise ValueError(f"there is no quest {quest_id} today")
    today.add(quest_id, amount)
    return quests_today()


def side_quest_add(title, date=None, time="", minutes=0):
    today.add_side(title, date, time, minutes)
    return quests_today()


def side_quest_done(id):
    if id not in {e["id"] for e in today.side()}:
        raise ValueError("there is no open side quest with that id")
    today.tick(id)
    return quests_today()


RUN = {f.__name__: f for f in (quests_today, quest_add_progress, side_quest_add, side_quest_done)}
