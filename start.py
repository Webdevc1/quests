"""Starts the hub and opens the page where you connect phones. run.bat calls this.
--sign-in     also start the hub at every sign-in, without the page
--no-sign-in  stop that, and close it"""
import json
import os
import sys
import time
import webbrowser
from pathlib import Path

import hub
import win

HERE = Path(__file__).resolve().parent
AT_SIGN_IN = Path(os.environ["APPDATA"]) / "Microsoft/Windows/Start Menu/Programs/Startup/Quests.cmd"


def up():
    if not win.running("QuestsHub"):
        win.start(HERE / "hub.py")
    for _ in range(60):
        try:
            return json.loads((hub.home() / "this-laptop.json").read_text())
        except (OSError, ValueError):
            time.sleep(0.1)
    sys.exit("The hub didn't start.")


if "--quiet" in sys.argv:                 # day-planner only wants up()
    pass
elif "--no-sign-in" in sys.argv:
    AT_SIGN_IN.unlink(missing_ok=True)
    win.first_copy("QuestsStop")
    print("The hub is closed and no longer starts by itself. Your quests stay where they are.")
elif "--sign-in" in sys.argv:
    pyw = Path(sys.executable).with_name("pythonw.exe")
    AT_SIGN_IN.parent.mkdir(parents=True, exist_ok=True)
    AT_SIGN_IN.write_text(f'@start "" "{pyw if pyw.exists() else sys.executable}" "{HERE / "hub.py"}"\n', encoding="utf-8")
    up()
    print("From now on your phone and the game stay in step.")
else:
    k = up()
    webbrowser.open(f"{k['url']}/setup#{k['setup']}")
    print("The page is open in your browser.")
