# Quests that sync

Your daily quests on the phone, on the laptop and with the family. Tick one with no signal, and it still lands correctly.

## Start

1. Double-click `run.bat`. A page opens. The Abyssal System game is in step from now on, by itself.
2. For the phone, once: double-click `phone-anywhere.bat`. It installs **Tailscale**, a private connection between your own devices, and asks you to sign in. Install Tailscale on the phone too, with the same account.
3. On the page, press **Connect a phone** and scan the code. In the phone's browser menu: **Add to Home screen**.

To have it there every day, double-click `start-at-sign-in.bat` once. The laptop doesn't have to be on when you tap something on the phone. It catches up later.

**Family:** add a name on the page and connect their phone the same way. They need Tailscale too, invited to yours or shared with. Everyone has their own quests. The family tab only shows how many are done.

## What happens when two devices change the same thing

| You do this, both offline | You get |
|---|---|
| One problem on the phone, one in the game | Two problems |
| Rename a side quest here, tick it off there | Renamed and ticked off |
| Rename a quest here, change its target there | The later one, as a whole. "30 min" and "3 pages" never become "30 pages" |
| Delete a quest here, change it there | The later one |
| Press "Done" on both | Done. The number may be higher than the target, which costs nothing |

The phone's clock may be wrong. The hub goes by its own, so a phone from the future can't win every time.

## How it works

| File | Job |
|---|---|
| `page/crdt.js` | The merging, and one round of talking to the hub |
| `crdt.py` | The same merging for the hub. The tests check that both always agree |
| `page/model.js` | Turns the game's big save into single changes, and back |
| `hub.py` | The small server on the laptop. Keeps the joined copy, checks everything that comes in |
| `phone.py` | The laptop's address, and the QR code (drawn from scratch) |
| `page/app.js`, `sw.js` | The phone page, and what makes it open without a signal |
| `today.py` | Today's quests for Alcom and Claude |

The **Plan** tab comes from the `day-planner` folder. Without that folder, the tab isn't there.

The game's own rules (`rules.js`) are used on the phone too, so depth, level and streak are always the same.

**Safe?** The hub only listens on this laptop. The phone comes in through Tailscale, which only lets in your own devices. Every phone has its own key, and you can disconnect it on the page.

## Tested

- 1,000 random edits on three devices, with one clock 5 hours ahead and one over a year behind, and every third message lost. All copies ended identical and every tap counted exactly once, in 31 different runs.
- The phone page in a phone-sized Chrome with the network cut, and the real game, both against the real hub.
- `node tests/sync.test.mjs` and `node tests/first_meeting.test.mjs`

## Explain it back

- [ ] Why is "problems solved" a counter and not simply the latest number?
- [ ] An answer from the hub gets lost and the phone sends everything again. Why does nothing count twice?
- [ ] Why does the order not matter when three devices meet in a random order?
- [ ] Why does a deleted quest leave something behind?
- [ ] What would go wrong if every device trusted its own clock?
