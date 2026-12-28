// Between the merging (cells) and the game (warden, days, events). The game's rules stay as they are.
//
//   w/<name>             a setting of the warden: name, since, armor, dive ...
//   w/spent              pearls spent                                 counter
//   w/owned/<tier>       an armor you own
//   q/<id>               a daily quest. As one piece: "30 min" and "3 pages" must never become "30 pages"
//   d/<date>/q/<id>      the quests as they were on that day
//   d/<date>/n/<id>      what you added by hand on that day           counter
//   d/<date>/v/<id>      a dive
//   e/<id>, e/<id>/done  a side quest, and apart from it whether it's done: renaming on one device and ticking on the other keeps both
import { read } from './crdt.js';

export const isCounter = p => p === 'w/spent' || /^d\/[^/]+\/n\//.test(p);
const byOrder = (a, b) => (a.at ?? 0) - (b.at ?? 0) || (a.id < b.id ? -1 : 1);
const bare = ({ at, ...q }) => q;

export function toGame(cells) {
  const S = { warden: { since: null, dailies: [], activeDive: null, armor: 0, spent: 0, owned: [0] }, days: {}, events: {} }, w = S.warden, own = new Set([0]);
  const day = d => S.days[d] ||= { date: d, quests: [], manual: {}, dives: {} };
  const done = {};
  for (const [p, cell] of Object.entries(cells)) {
    const v = read(cell), [k, a, b, ...rest] = p.split('/');
    if (v === null || v === undefined) continue;
    if (k === 'w') { if (a === 'owned') { if (v) own.add(+b); } else if (a === 'dive') w.activeDive = v; else w[a] = v; }
    else if (k === 'q') w.dailies.push(v);
    else if (k === 'e') { if (b === 'done') done[a] = v; else S.events[a] = { ...v }; }
    else if (k === 'd') { const D = day(a), id = rest.join('/'); if (b === 'q') D.quests.push(v); else if (b === 'n') D.manual[id] = v; else if (b === 'v') D.dives[id] = v; }
  }
  w.dailies = w.dailies.sort(byOrder).map(bare); w.owned = [...own].sort((x, y) => x - y);
  for (const D of Object.values(S.days)) D.quests = D.quests.length ? D.quests.sort(byOrder).map(bare) : w.dailies.map(q => ({ ...q }));
  for (const [id, e] of Object.entries(S.events)) e.done = !!done[id];
  if (!w.since) w.needsSetup = true;
  return S;
}

// What a save means, as single changes. The game only ever hands over its whole state, so this compares it with what the copy says.
export function fromGame(copy, S) {
  const w = S.warden, want = {}, count = {};
  for (const [k, v] of Object.entries(w)) if (!['dailies', 'activeDive', 'spent', 'owned', 'needsSetup'].includes(k) && v !== undefined) want['w/' + k] = v;
  want['w/dive'] = w.activeDive || null; count['w/spent'] = +w.spent || 0;
  for (const i of w.owned || []) if (i) want['w/owned/' + i] = true;
  (w.dailies || []).forEach((q, at) => { want['q/' + q.id] = { ...q, at }; });
  for (const [d, D] of Object.entries(S.days || {})) {
    (D.quests || []).forEach((q, at) => { want[`d/${d}/q/${q.id}`] = { ...q, at }; });
    for (const [id, n] of Object.entries(D.manual || {})) count[`d/${d}/n/${id}`] = Math.round(+n || 0);
    for (const [id, v] of Object.entries(D.dives || {})) want[`d/${d}/v/${id}`] = v;
  }
  for (const [id, e] of Object.entries(S.events || {})) { const { done, ...rest } = e; want['e/' + id] = rest; want[`e/${id}/done`] = !!done; }
  const flat = x => JSON.stringify(x, (k, v) => v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => a < b ? -1 : 1)) : v);
  let n = 0;
  for (const [p, v] of Object.entries(want)) if (flat(copy.get(p) ?? null) !== flat(v ?? null)) { copy.set(p, v ?? null); n++; }
  for (const [p, v] of Object.entries(count)) { const now = copy.get(p) || 0; if (now !== v) { copy.add(p, v - now); n++; } }
  // something is gone from the save: a quest you removed, a side quest you deleted. Days are never deleted.
  for (const [p, cell] of Object.entries(copy.cells)) {
    if (isCounter(p) || read(cell) === null || p in want) continue;
    if (/^(q|e)\//.test(p) || /^d\/[^/]+\/q\//.test(p) && S.days?.[p.split('/')[1]]) { copy.set(p, null); n++; }
  }
  return n;
}
