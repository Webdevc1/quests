// node tests/sync.test.mjs      Three devices, one hub, a bad connection, and 1,000 random edits. Needs Python for the hub.
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Copy, join, same, read, stampOf } from '../page/crdt.js';
import { toGame, fromGame, isCounter } from '../page/model.js';

const HERE = path.dirname(fileURLToPath(import.meta.url)), PY = process.env.PYTHON || (process.platform === 'win32' ? 'python' : 'python3');
let seed = +(process.argv[2] || 1);
const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; }, int = n => Math.floor(rnd() * n), one = a => a[int(a.length)];
const wait = ms => new Promise(r => setTimeout(r, ms));
const sorted = o => JSON.stringify(o, (k, v) => v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => a < b ? -1 : 1)) : v);

const home = mkdtempSync(path.join(tmpdir(), 'quests-')), port = 20000 + int(20000);
const hub = spawn(PY, ['-c', `import sys; sys.path.insert(0, ${JSON.stringify(path.join(HERE, '..'))}); import hub; hub.serve(${port}).serve_forever()`], { env: { ...process.env, QUESTS_HOME: home, QUESTS_PORT: String(port) }, stdio: ['ignore', 'inherit', 'inherit'] });
const url = `http://127.0.0.1:${port}`;
for (let i = 0; ; i++) { try { await fetch(url + '/crdt.js'); break; } catch { if (i > 60) throw new Error('the hub did not start'); await wait(100); } }
const keys = JSON.parse(readFileSync(path.join(home, 'this-laptop.json'), 'utf8'));
const post = async (what, body, key) => { const r = await fetch(`${url}/${what}`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(key ? { Authorization: 'Bearer ' + key } : {}) }, body: JSON.stringify(body) }); const j = await r.json(); if (!r.ok) throw Object.assign(new Error(j.error), { code: r.status }); return j; };
const setup = (what, body = {}) => post('setup/' + what, body, keys.setup);
async function phone(person, name) { const { url: u } = await setup('code', { person }); return post('pair', { code: u.split('pair=')[1], name }); }

const tests = {
  'joining does not care about order or repeats'() {
    const cell = () => rnd() < .5 ? { c: Object.fromEntries(['aaaa', 'bbbb', 'cccc'].filter(() => rnd() < .6).map(d => [d, [int(9), int(9)]])) } : null;
    const reg = () => ({ v: int(5), t: stampOf(1000 + int(5), int(3), one(['aaaa', 'bbbb', 'cccc'])) });
    for (let i = 0; i < 20000; i++) {
      const f = rnd() < .5 ? () => cell() || { c: {} } : reg, [a, b, c] = [f(), f(), f()];
      if (a.t && (a.t === b.t || b.t === c.t || a.t === c.t)) continue;            // a stamp is only ever written once
      assert(same(join(a, b), join(b, a))); assert(same(join(join(a, b), c), join(a, join(b, c)))); assert(same(join(a, a), a)); assert(same(join(join(a, b), b), join(a, b)));
    }
  },
  'JavaScript and Python join the same way'() {
    const rows = [];
    for (let i = 0; i < 3000; i++) { const reg = () => ({ v: one([null, 'x', { a: 1 }]), t: stampOf(Date.now() - int(1e10), int(5), one(['aaaa', 'bbbb'])) }), cnt = () => ({ c: Object.fromEntries(['aaaa', 'bbbb', 'cccc'].filter(() => rnd() < .6).map(d => [d, [int(9), int(9)]])) }); const f = rnd() < .5 ? reg : cnt; rows.push([f(), f()]); }
    const r = spawnSync(PY, ['-c', `import sys,json; sys.path.insert(0, ${JSON.stringify(path.join(HERE, '..'))}); from crdt import join,read; print(json.dumps([[join(a,b),read(join(a,b))] for a,b in json.load(sys.stdin)]))`], { input: JSON.stringify(rows), encoding: 'utf8', maxBuffer: 1e8 });
    JSON.parse(r.stdout).forEach(([j, v], i) => { const mine = join(...rows[i]); assert.equal(sorted(j), sorted(mine)); assert.equal(sorted(v), sorted(read(mine))); });
  },
  async '1,000 random edits on three devices, offline, with a connection that breaks'() {
    const me = await setup('person', { name: 'Test' }), ids = [await phone(me.id, 'phone'), await phone(me.id, 'laptop'), await phone(me.id, 'tablet')];
    let up = true, lost = 0, rounds = 0;
    const off = [0, 3600e3 * 5, -86400e3 * 400];                       // one clock is 5 hours ahead, one over a year behind
    const devs = ids.map((d, i) => ({ ...d, copy: new Copy(d.device, {}, () => Date.now() + off[i]) }));
    const ask = d => async body => {                                    // requests vanish, and answers vanish after the hub already took the edits in
      rounds++; if (rnd() < .2) { lost++; throw new Error('no signal'); }
      const r = await post('sync', body, d.key); if (rnd() < .2) { lost++; throw new Error('no signal'); } return r;
    };
    const truth = {}, days = ['2026-12-24', '2026-12-25', '2026-12-26'], qs = ['dsa', 'build', 'body', 'voice'];
    for (let i = 0; i < 1000; i++) {
      const d = one(devs), k = rnd();
      if (k < .5) { const p = `d/${one(days)}/n/${one(qs)}`, n = one([1, 1, 1, 15, -1]); d.copy.add(p, n); truth[p] = (truth[p] || 0) + n; }
      else if (k < .7) d.copy.set('e/s' + int(12), { title: 'side ' + i, date: one(days) });
      else if (k < .8) d.copy.set(`e/s${int(12)}/done`, rnd() < .5);
      else if (k < .9) d.copy.set('q/' + one(qs), rnd() < .2 ? null : { id: 'dsa', name: 'n' + i, target: int(9) + 1, unit: 'min', stat: 'INT', xp: 20, at: int(4) });
      else d.copy.set('w/' + one(['name', 'armor']), i);
      if (rnd() < .15) { const x = one(devs); await x.copy.sync(ask(x)).catch(() => { }); }
    }
    for (let quiet = 0, i = 0; quiet < 6 && i < 400; i++) { let calm = true; for (const d of devs) { try { const r = await d.copy.sync(ask(d)); if (r.more || r.changed.length) calm = false; } catch { calm = false; } } quiet = calm ? quiet + 1 : 0; }
    const [a, b, c] = devs.map(d => sorted(d.copy.cells)); assert.equal(a, b); assert.equal(b, c);
    for (const [p, n] of Object.entries(truth)) assert.equal(devs[0].copy.get(p), n, p);
    assert(devs.every(d => d.copy.dirty.size === 0));
    console.log(`      ${Object.keys(devs[0].copy.cells).length} cells, ${rounds} rounds, ${lost} lost on the way, every tap counted once`);
  },
  async 'a phone with a wrong clock cannot win for ever'() {
    const p = await setup('person', { name: 'Clock' }), A = await phone(p.id, 'a'), B = await phone(p.id, 'b');
    const a = new Copy(A.device, {}, () => Date.now() + 86400e3 * 3650), b = new Copy(B.device);
    a.set('w/name', 'from the future'); for (let i = 0; i < 3; i++) await a.sync(m => post('sync', m, A.key));
    await b.sync(m => post('sync', m, B.key)); assert.equal(b.get('w/name'), 'from the future');
    await wait(5); b.set('w/name', 'today'); await b.sync(m => post('sync', m, B.key)); await a.sync(m => post('sync', m, A.key)); assert.equal(a.get('w/name'), 'today');
    a.set('w/name', 'later'); await a.sync(m => post('sync', m, A.key)); await b.sync(m => post('sync', m, B.key)); assert.equal(b.get('w/name'), 'later');
  },
  'a game becomes cells and comes back the same'() {
    const S = { warden: { since: '2026-12-01', name: 'Daksh', dailies: [{ id: 'dsa', name: 'DSA', target: 3, unit: 'problems', stat: 'INT', xp: 25 }, { id: 'body', name: 'Workout', target: 30, unit: 'min', stat: 'STR', xp: 20 }], activeDive: { id: 'v1', job: 'x', minutes: 45, start: 5, pausedMs: 0, pausedAt: null }, armor: 1, spent: 300, owned: [0, 1], created: 1 },
      days: { '2026-12-24': { date: '2026-12-24', quests: [{ id: 'body', name: 'Workout', target: 30, unit: 'min', stat: 'STR', xp: 20 }, { id: 'dsa', name: 'DSA', target: 3, unit: 'problems', stat: 'INT', xp: 25 }], manual: { dsa: 3, body: -15 }, dives: { v0: { min: 45, qid: 'body', status: 'passed' } } } }, events: { e1: { title: 'Dentist', date: '2026-12-26', done: true } } };
    const c = new Copy('aaaa'); assert(fromGame(c, S) > 5); assert.equal(sorted(toGame(c.cells)), sorted(S)); assert.equal(fromGame(c, S), 0);
    S.warden.dailies.pop(); S.days['2026-12-24'].manual.dsa = 4; delete S.events.e1; fromGame(c, S); const back = toGame(c.cells);
    assert.equal(back.warden.dailies.length, 1); assert.equal(back.days['2026-12-24'].manual.dsa, 4); assert.deepEqual(back.events, {});
  },
  'both add one while apart: that makes two'() {
    const base = new Copy('aaaa'); base.add('d/2026-12-24/n/dsa', 1);
    const a = new Copy('bbbb', JSON.parse(JSON.stringify(base.toSave()))), b = new Copy('cccc', JSON.parse(JSON.stringify(base.toSave())));
    const A = toGame(a.cells), B = toGame(b.cells); A.days['2026-12-24'].manual.dsa++; B.days['2026-12-24'].manual.dsa++; fromGame(a, A); fromGame(b, B);
    a.take(b.cells); b.take(a.cells); assert.equal(a.get('d/2026-12-24/n/dsa'), 3); assert.equal(b.get('d/2026-12-24/n/dsa'), 3);
  },
  'renamed here, ticked there: both stay'() {
    const a = new Copy('aaaa'); a.set('e/x', { title: 'Gym', date: '2026-12-25' }); a.set('e/x/done', false); const b = new Copy('bbbb', JSON.parse(JSON.stringify(a.toSave())));
    const A = toGame(a.cells), B = toGame(b.cells); A.events.x.title = 'Gym at 6'; B.events.x.done = true; fromGame(a, A); fromGame(b, B); a.take(b.cells);
    assert.deepEqual(toGame(a.cells).events.x, { title: 'Gym at 6', date: '2026-12-25', done: true });
  },
  async 'strangers get nothing'() {
    const code = async f => { try { await f(); return 200; } catch (e) { return e.code; } };
    assert.equal(await code(() => post('sync', { since: 0 }, 'nope')), 401); assert.equal(await code(() => post('setup/look', {}, keys.game.key)), 403); assert.equal(await code(() => post('setup/code', { person: 'me' })), 403);
    const { url: u } = await setup('code', { person: 'me' }), c = u.split('pair=')[1]; const d = await post('pair', { code: c, name: 'x' }); assert.equal(await code(() => post('pair', { code: c })), 403);
    for (const bad of [{ '../x': { v: 1, t: stampOf(1, 0, 'aaaa') } }, { 'w/name': { v: 1 } }, { 'w/name': { v: 'x'.repeat(9000), t: stampOf(1, 0, 'aaaa') } }, { 'w/spent': { c: { aaaa: [-5, 0] } } }, { 'w/spent': { v: 5, t: stampOf(1, 0, 'aaaa') } }]) assert.equal(await code(() => post('sync', { since: 0, cells: bad }, d.key)), 400);
    await post('sync', { since: 0, cells: { 'w/spent': { c: { [d.device]: [5, 0], ffffffff: [900, 0] } } } }, d.key); const r = await post('sync', { since: 0, cells: {} }, d.key); assert.deepEqual(r.cells['w/spent'], { c: { [d.device]: [5, 0] } });
    const raw = await new Promise(res => import('node:http').then(h => { const q = h.request({ port, host: '127.0.0.1', path: '/', headers: { Host: 'evil.example' } }, x => res(x.statusCode)); q.end(); })); assert.equal(raw, 421);
    for (let i = 0; i < 12; i++) await code(() => post('pair', { code: 'x' + i })); assert.equal(await code(() => post('pair', { code: 'y' })), 429);
  },
  async 'people cannot read each other, only the family board'() {
    const a = await setup('person', { name: 'Mom' }); const c = await setup('code', { person: a.id }).then(x => x.url.split('pair=')[1]);
    const r0 = await post('sync', { since: 0, cells: {} }, keys.game.key); assert(!JSON.stringify(r0).includes('secret plan'));
    const S = keys.helper; await post('sync', { since: 0, cells: { 'e/plan': { v: { title: 'secret plan' }, t: stampOf(Date.now(), 0, S.device) }, board: { v: { done: 2, total: 4 }, t: stampOf(Date.now(), 1, S.device) } } }, S.key);
    // pairing is blocked after the wrong codes above, so look with another person's key made earlier
    const r = await post('sync', { since: 0, cells: {} }, other.key); assert(!JSON.stringify(r).includes('secret plan')); assert.equal(r.family.me.done, 2);
  },
};
const other = await phone((await setup('person', { name: 'Dad' })).id, 'dad');
let bad = 0;
for (const [name, f] of Object.entries(tests)) { try { await f(); console.log('ok    ' + name); } catch (e) { bad++; console.log('FAIL  ' + name + '\n' + e.stack.split('\n').slice(0, 8).join('\n')); } }
hub.kill(); console.log(`${Object.keys(tests).length - bad} of ${Object.keys(tests).length} passed`); process.exit(bad ? 1 : 0);
