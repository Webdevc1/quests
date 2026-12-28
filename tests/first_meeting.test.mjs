// node tests/first_meeting.test.mjs     The first time the game and the phone meet. Needs abyssal-system next to this folder.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const G = new URL(process.env.GAME || '../../abyssal-system/game/src/core/', import.meta.url);
const { firstMeeting } = await import(new URL('store.js', G));
for (const f of ['crdt.js', 'model.js']) assert.equal(readFileSync(new URL(f, G), 'utf8').replace(/\r/g, ''), readFileSync(new URL('../page/' + f, import.meta.url), 'utf8').replace(/\r/g, ''), f + ' must be the same file in both places');
const q = (id, name = id) => ({ id, name, target: 3, unit: 'min', stat: 'INT', xp: 20 });
const hub = { warden: { since: '2026-12-20', name: 'Daksh', dailies: [q('dsa'), q('run')], owned: [0], spent: 0, armor: 0, activeDive: null }, days: { '2026-12-24': { date: '2026-12-24', quests: [q('dsa')], manual: { dsa: 1 }, dives: { p1: { min: 45 } } } }, events: { e1: { title: 'phone' } } };
const game = { warden: { since: '2026-12-13', name: '', dailies: [q('dsa'), q('body')], owned: [0, 1], spent: 300, armor: 1, activeDive: null }, days: { '2026-12-14': { date: '2026-12-14', quests: [], manual: {}, dives: {} }, '2026-12-24': { date: '2026-12-24', quests: [q('dsa'), q('body')], manual: { dsa: 2 }, dives: { g1: { min: 30 } } } }, events: { e2: { title: 'game' } } };
const m = firstMeeting(hub, game), d = m.days['2026-12-24'];
assert.equal(m.warden.since, '2026-12-13'); assert.equal(m.warden.name, 'Daksh'); assert.deepEqual(m.warden.dailies.map(x => x.id), ['dsa', 'run', 'body']); assert.deepEqual(m.warden.owned, [0, 1]); assert.equal(m.warden.spent, 300);
assert.equal(d.manual.dsa, 3); assert.deepEqual(Object.keys(d.dives).sort(), ['g1', 'p1']); assert.deepEqual(d.quests.map(x => x.id), ['dsa', 'body']); assert(m.days['2026-12-14']); assert.deepEqual(Object.keys(m.events).sort(), ['e1', 'e2']);
assert.equal(firstMeeting({ warden: { since: null } }, game), game); assert.equal(firstMeeting(hub, { warden: { since: '2026-12-25', dailies: [] }, days: {}, events: {} }), hub);
console.log('ok    nothing is lost when they meet');
