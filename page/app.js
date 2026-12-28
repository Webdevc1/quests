// The page on the phone. It works on its own copy, so every tap counts at once, with or without a signal.
import { Copy } from './crdt.js';
import { toGame, fromGame } from './model.js';
import { derive, dayProgress, today, key, num, nice, addD, stepFor, QUEST_PRESETS, UNITS } from './rules.js';

let planner = null; try { planner = { ...await import('./planner.js'), ...await import('./words.js') }; } catch { }      // only when day-planner is there too

const $ = s => document.querySelector(s), page = $('#page');
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const STORE = 'quests-v1';
let me = null, copy = null, family = {}, S, D, tab = 'today', state = { text: '', at: 0 }, editing = null, adding = false, reporting = null;

function open() { try { const o = JSON.parse(localStorage.getItem(STORE)); if (o?.me) { me = o.me; copy = new Copy(me.device, o.copy); family = o.family || {}; } } catch { } }
function keep() { try { localStorage.setItem(STORE, JSON.stringify({ me, copy: copy.toSave(), family })); } catch { toast('This phone has no room left to save.'); } }
let hide; function toast(t) { $('#toast').textContent = t; $('#toast').classList.add('on'); clearTimeout(hide); hide = setTimeout(() => $('#toast').classList.remove('on'), 2600); }

// ---------- changes ----------
function change(f) { S = toGame(copy.cells); f(S); fromGame(copy, S); keep(); draw(); soon(); }
const dayOf = (S, d = today()) => S.days[d] ||= { date: d, quests: S.warden.dailies.map(q => ({ ...q })), manual: {}, dives: {} };
function board() {                     // what the family sees: numbers, never what you're working on
  const T = D.T, b = { done: T.done.length, total: T.qs.length, level: D.lv, streak: D.streak, date: today() }, old = copy.get('board');
  if (S.warden.name && JSON.stringify(old) !== JSON.stringify(b)) { copy.set('board', b); keep(); }
}

// ---------- the hub ----------
let busy = false, again = false, timer;
async function ask(what, body) {
  const r = await fetch(what, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(me ? { Authorization: 'Bearer ' + me.key } : {}) }, body: JSON.stringify(body), signal: AbortSignal.timeout?.(12000) });
  const j = await r.json(); if (!r.ok) throw Object.assign(new Error(j.error), { code: r.status }); return j;
}
async function sync() {
  if (!copy) return; if (busy) { again = true; return; }
  busy = true;
  try {
    let r, moved = 0, n = 0;
    do { r = await copy.sync(async b => { const a = await ask('sync', b); if (a.family) family = a.family; return a; }); moved += r.changed.length; } while (r.more && ++n < 50);
    state = { ok: true, at: Date.now() }; keep(); if (moved && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName)) draw(); else foot();
  } catch (e) { state = { ...state, ok: false, gone: e.code === 401 }; foot(); }
  busy = false; if (again) { again = false; soon(); }
}
const soon = () => { clearTimeout(timer); timer = setTimeout(sync, 250); };
function foot() {
  const el = $('#state'); if (!el) return; const n = copy.dirty.size, at = state.at ? new Date(state.at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : '';
  el.textContent = state.gone ? 'This phone was disconnected on the laptop. Scan a new code there.' : state.ok ? `In step with the laptop, ${at}` : n ? `Saved on this phone. ${n} change${n > 1 ? 's' : ''} will go to the laptop when it's reachable.` : `The laptop isn't reachable right now.${at ? ` Last in step: ${at}` : ''}`;
}

// ---------- drawing ----------
const left = ad => ad.minutes * 60000 - (Date.now() - ad.start - (ad.pausedMs || 0) - (ad.pausedAt ? Date.now() - ad.pausedAt : 0));
const time = ms => { const s = Math.max(0, Math.ceil(ms / 1000)), p = n => String(n).padStart(2, '0'); return s >= 3600 ? `${Math.floor(s / 3600)}:${p(Math.floor(s % 3600 / 60))}:${p(s % 60)}` : `${p(Math.floor(s / 60))}:${p(s % 60)}`; };
const WATER = ['#2a86a3', '#1f6d8c', '#154f6b', '#0e3a52', '#0a2a3d', '#071c2a'];
function draw() {
  if (!copy) return welcome();
  S = toGame(copy.cells); D = derive(S);
  const setup = !!S.warden.needsSetup; $('#nav').hidden = setup && !editing;
  document.querySelectorAll('#nav button').forEach(b => b.toggleAttribute('aria-current', false)); document.querySelector(`#nav [data-tab=${tab}]`).setAttribute('aria-current', 'page');
  if (setup || editing) { header(setup ? 'Your daily quests' : 'Edit quests', 'Two to five is a good start'); return editor(setup); }
  board();
  const T = D.T, open = T.qs.length - T.done.length;
  document.body.style.setProperty('--surface', WATER[D.zi]);
  $('#top').innerHTML = `<div class="who"><span>${esc(S.warden.name || 'Warden')}</span><span>${esc(nice(today()))}</span></div>
    <h1>${T.all ? 'All clear' : `${open} quest${open === 1 ? '' : 's'} left`}</h1><p class="sub">${T.all ? 'Nothing hunts you tonight.' : 'Clear them before midnight.'}</p>
    <div class="stats"><span><b>${num(D.depth)} m</b>${esc(D.zone.name)}</span><span><b>${D.lv}</b>Level</span><span><b>${D.streak}</b>Day streak</span></div>`;
  ({ today: drawToday, plan: () => planner.draw(page, context), side: drawSide, family: drawFamily })[tab]();
  page.insertAdjacentHTML('beforeend', '<p class="end" id="state"></p>'); foot();
}
const header = (h, p) => { $('#top').innerHTML = `<h1>${esc(h)}</h1><p class="sub">${esc(p)}</p>`; };
function drawToday() {
  const T = D.T, ad = S.warden.activeDive, wait = Object.entries(S.days[today()]?.dives || {}).filter(([, v]) => v.status === 'awaiting');
  page.innerHTML = (T.pen && T.pen.result !== 'sealed' ? `<p class="warn">Containment breach: ${esc(T.pen.monster)} is loose. One dive of 45 minutes today, or you lose another 150 m.</p>` : '')
    + (ad ? `<section class="dive"><p class="soft">${ad.pausedAt ? 'Paused' : 'Dive'}: ${esc(ad.job)}</p><b class="t" id="clock">${time(left(ad))}</b><div class="acts" style="margin-top:12px"><button class="b" data-do="pause">${ad.pausedAt ? 'Go on' : 'Pause'}</button><button class="b quiet" data-do="abort">Surface early</button></div></section>` : '')
    + wait.map(([id, v]) => reporting === id ? `<section class="dive"><label for="said">What did you finish in ${v.min} minutes on "${esc(v.job)}"?</label><textarea id="said" rows="3" maxlength="600"></textarea><div class="acts" style="margin-top:10px"><button class="b main" data-pass="${esc(id)}">Tell the Judge</button><button class="b quiet" data-fail="${esc(id)}">I didn't finish</button></div></section>`
      : `<section class="dive"><p>${v.min} minutes on "${esc(v.job)}" are over.</p><div class="acts" style="margin-top:10px"><button class="b main" data-report="${esc(id)}">Report to the Judge</button></div></section>`).join('')
    + T.qs.map(q => {
      const v = T.prog[q.id] || 0, done = v >= q.target, step = stepFor(q);
      return `<section class="q${done ? ' done' : ''}"><div class="row"><span class="nm">${esc(q.name)}</span><span class="num">${num(v)} of ${num(q.target)} ${esc(q.unit)}</span></div><div class="bar"><i style="width:${Math.min(100, v / q.target * 100)}%"></i></div>
        <div class="acts"><button class="b${done ? '' : ' main'} grow" data-add="${esc(q.id)}" data-n="${step}">+ ${num(step)}${step > 1 ? ' ' + esc(q.unit) : ''}</button>${done ? '' : `<button class="b" data-full="${esc(q.id)}">Done</button>`}${!done && q.unit === 'min' && !ad ? `<button class="b" data-dive="${esc(q.id)}">Dive</button>` : ''}<button class="b" data-add="${esc(q.id)}" data-n="-${step}" aria-label="Take ${step} back"${v > 0 ? '' : ' disabled'}>−</button></div></section>`;
    }).join('') + '<p style="padding-top:14px"><button class="b quiet" data-do="edit">Edit quests</button></p>';
}
function drawSide() {
  const all = Object.entries(S.events).map(([id, e]) => ({ id, ...e })).sort((a, b) => (a.date + (a.time || '99')).localeCompare(b.date + (b.time || '99'))), t = today();
  const show = all.filter(e => !e.done && e.date <= addD(t, 60) || e.done && e.date >= addD(t, -1));
  page.innerHTML = (adding ? `<form id="add"><label for="sTitle">What</label><input id="sTitle" maxlength="80" required autocomplete="off"><div class="two"><div><label for="sDate">Day</label><input id="sDate" type="date" value="${t}" required></div><div><label for="sTime">Time, if there is one</label><input id="sTime" type="time"></div></div><div class="acts" style="margin-top:14px"><button class="b main grow">Add</button><button type="button" class="b quiet" data-do="noadd">Cancel</button></div></form>` : '<p style="padding-top:16px"><button class="b main wide" data-do="add">Add a side quest</button></p>')
    + (show.length ? show.map(e => `<div class="side${e.done ? ' on' : ''}"><span class="hit" data-tick="${esc(e.id)}"><button class="tick" aria-label="${e.done ? 'Not done' : 'Done'}: ${esc(e.title)}">${e.done ? '✓' : ''}</button></span><div class="grow t">${esc(e.title)}<small>${e.date < t && !e.done ? 'Late: ' : ''}${e.date === t ? 'Today' : esc(nice(e.date))}${e.time ? ', ' + esc(e.time) : ''}</small></div><button class="b quiet" data-drop="${esc(e.id)}" aria-label="Delete ${esc(e.title)}">✕</button></div>`).join('') : '<p class="soft" style="padding:18px 0">Nothing planned. Things with a date go here, like a deadline or a call.</p>');
}
function drawFamily() {
  const rows = Object.values(family).sort((a, b) => (b.date === today()) - (a.date === today()) || b.done / b.total - a.done / a.total);
  page.innerHTML = rows.length ? rows.map(p => { const now = p.date === today(); return `<section class="person"><div class="row"><span>${esc(p.name)}</span><span>${now ? `${+p.done || 0} of ${+p.total || 0}` : ''}</span></div><div class="bar"><i style="width:${now && p.total ? Math.min(100, p.done / p.total * 100) : 0}%"></i></div><small>${now ? `Level ${+p.level || 1}, ${+p.streak || 0} days in a row` : 'Not here yet today'}</small></section>`; }).join('') : '<p class="soft" style="padding:18px 0">Nobody else yet. Add people on the laptop.</p>';
}

// ---------- first time ----------
function welcome(text = '') {
  $('#nav').hidden = true; header('Quests', 'Your quests, in your pocket');
  page.innerHTML = `<h2>${esc(text || 'Connect this phone')}</h2><p class="soft">On the laptop, open <b>quests</b>, press <b>Connect a phone</b>, and scan the code with your camera.</p>`;
}
async function pair(code) {
  header('Quests', 'Connecting'); page.innerHTML = '';
  try {
    const name = /iPhone|iPad/.test(navigator.userAgent) ? 'iPhone' : /Android/.test(navigator.userAgent) ? 'Android phone' : 'Browser';
    me = await ask('pair', { code, name }); copy = new Copy(me.device); keep(); await sync(); draw(); toast('Connected');
  } catch (e) { me = null; copy = null; welcome(e.code ? e.message : 'The laptop isn\'t reachable'); }
}

// ---------- picking quests ----------
function editor(first) {
  editing ||= { name: S.warden.name || '', list: first ? [] : S.warden.dailies.map(q => ({ ...q })) };
  const E = editing, has = id => E.list.some(q => q.id === id);
  page.innerHTML = `<label for="eName">Your name</label><input id="eName" maxlength="24" value="${esc(E.name)}" placeholder="Warden" autocomplete="off">
    ${E.list.map((q, i) => `<div class="side"><div class="grow">${esc(q.name)}</div><input type="number" inputmode="numeric" min="1" data-target="${i}" value="${+q.target}" style="width:88px" aria-label="How much: ${esc(q.name)}"><span class="soft">${esc(q.unit)}</span><button class="b quiet" data-un="${i}" aria-label="Remove ${esc(q.name)}">✕</button></div>`).join('') || '<p class="soft" style="padding-top:16px">Tap some below.</p>'}
    <div class="acts" style="margin-top:16px"><button class="b main grow" data-do="saveq"${E.list.length ? '' : ' disabled'}>${first ? 'Start' : 'Save'}</button>${first ? '' : '<button class="b quiet" data-do="noedit">Cancel</button>'}</div>
    ${QUEST_PRESETS.map(c => `<h2>${esc(c.cat)}</h2><div class="chips">${c.quests.map(q => `<button class="b" data-pre="${esc(q.id)}"${has(q.id) ? ' disabled' : ''}>${esc(q.name)}</button>`).join('')}</div>`).join('')}
    <h2>Your own</h2><form id="own"><label for="oName">Quest</label><input id="oName" maxlength="60" required autocomplete="off"><div class="two"><div><label for="oN">How much</label><input id="oN" type="number" inputmode="numeric" min="1" value="30" required></div><div><label for="oU">Of what</label><select id="oU">${UNITS.map(u => `<option>${u}</option>`).join('')}</select></div></div><button class="b wide" style="margin-top:12px">Add it</button></form><p class="end"></p>`;
}

// what the Plan tab gets to work with
const context = {
  get S() { return S; }, get T() { return D.T; }, get copy() { return copy; }, get date() { return today(); }, change, toast, key, uid: p => uid(p),
  redraw() { keep(); draw(); soon(); }, refresh() { S = toGame(copy.cells); D = derive(S); },
};

// ---------- taps ----------
const uid = p => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
function add(id, n) {
  change(S => { const day = dayOf(S), q = day.quests.find(x => x.id === id); if (!q) return; const { prog } = dayProgress(day, day.quests), man = +day.manual[id] || 0, dives = (prog[id] || 0) - Math.max(0, man); day.manual[id] = Math.max(-dives, man + n); });
}
const DO = {
  pause: () => change(({ warden: { activeDive: ad } }) => { if (!ad) return; const n = Date.now(); if (ad.pausedAt) { ad.pausedMs = (ad.pausedMs || 0) + n - ad.pausedAt; ad.pausedAt = null; } else ad.pausedAt = n; }),
  abort: b => { if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Lose this dive?'; return; } change(S => { S.warden.activeDive = null; }); },
  edit: () => { editing = null; editing = { name: S.warden.name || '', list: S.warden.dailies.map(q => ({ ...q })) }; draw(); scrollTo(0, 0); }, noedit: () => { editing = null; draw(); },
  saveq: () => { const E = editing, first = S.warden.needsSetup; editing = null; change(S => { S.warden.name = E.name.trim() || 'Warden'; S.warden.dailies = E.list; delete S.warden.needsSetup; if (first) { S.warden.since = today(); S.warden.created = Date.now(); } if (S.days[today()]) S.days[today()].quests = E.list.map(q => ({ ...q })); }); scrollTo(0, 0); },
  add: () => { adding = true; draw(); $('#sTitle').focus(); }, noadd: () => { adding = false; draw(); },
};
page.addEventListener('click', e => {
  if (tab === 'plan' && planner.act(e, context, planner.understand)) return;
  const tick = e.target.closest('[data-tick]'); if (tick) return change(S => { const x = S.events[tick.dataset.tick]; if (x) x.done = !x.done; });
  const b = e.target.closest('button'); if (!b || b.disabled) return; const d = b.dataset, t = today();
  if (d.do) DO[d.do](b);
  else if (d.add) add(d.add, +d.n);
  else if (d.full) { const q = D.T.qs.find(x => x.id === d.full); add(q.id, q.target - (D.T.prog[q.id] || 0)); toast(`${q.name}: cleared`); }
  else if (d.dive) { const q = D.T.qs.find(x => x.id === d.dive), m = Math.min(600, Math.max(5, q.target - (D.T.prog[q.id] || 0))); change(S => { S.warden.activeDive = { id: uid('v'), job: q.name, minutes: m, proof: 'report', qid: q.id, forQuest: q.id, start: Date.now(), pausedMs: 0, pausedAt: null }; }); }
  else if (d.report) { reporting = d.report; draw(); $('#said').focus(); }
  else if (d.pass) { const said = $('#said').value.trim(); if (!said) return $('#said').focus(); reporting = null; change(S => { const v = S.days[t]?.dives[d.pass]; if (v) { v.status = 'passed'; v.report = said; } }); toast('The door opens'); }
  else if (d.fail) { reporting = null; change(S => { const v = S.days[t]?.dives[d.fail]; if (v) v.status = 'failed'; }); }
  else if (d.drop) { if (!d.sure) { d.sure = 1; b.textContent = 'Delete?'; return; } change(S => { delete S.events[d.drop]; }); }
  else if (d.pre) { const q = QUEST_PRESETS.flatMap(c => c.quests).find(x => x.id === d.pre); if (editing.list.length < 8) editing.list.push({ ...q }); keepEdit(); }
  else if (d.un) { editing.list.splice(+d.un, 1); keepEdit(); }
});
function keepEdit() { const y = scrollY; draw(); scrollTo(0, y); }
page.addEventListener('input', e => { if (e.target.id === 'eName') editing.name = e.target.value; const i = e.target.dataset.target; if (i !== undefined) editing.list[+i].target = Math.max(1, Math.round(+e.target.value || 1)); });
page.addEventListener('submit', e => {
  e.preventDefault();
  if (tab === 'plan' && planner.act(e, context, planner.understand)) return;
  if (e.target.id === 'add') { const x = { title: $('#sTitle').value.trim(), date: $('#sDate').value, time: $('#sTime').value }; if (!x.title || !x.date) return; adding = false; change(S => { S.events[uid('s')] = { ...x, minutes: 0, done: false }; }); }
  if (e.target.id === 'own') { const name = $('#oName').value.trim(); if (name && editing.list.length < 8) { editing.list.push({ id: uid('c'), name, target: Math.max(1, Math.round(+$('#oN').value || 1)), unit: $('#oU').value, stat: 'CRF', xp: 20 }); draw(); scrollTo(0, 0); } }
});
$('#nav').addEventListener('click', e => { const b = e.target.closest('[data-tab]'); if (b) { tab = b.dataset.tab; editing = null; adding = false; draw(); scrollTo(0, 0); } });

// ---------- time ----------
let day = today();
setInterval(() => {
  if (!copy) return; const ad = S?.warden.activeDive;
  if (ad && left(ad) <= 0) {           // it may have ended long ago, while the phone was in your pocket: it counts for the day it ended
    const d = key(new Date(ad.start + ad.minutes * 60000 + (ad.pausedMs || 0)));
    change(S => { const a = S.warden.activeDive; if (!a) return; dayOf(S, d).dives[a.id] = { min: a.minutes, qid: a.qid || '', forQuest: a.forQuest || '', job: a.job, proof: a.proof, at: Date.now(), status: 'awaiting' }; S.warden.activeDive = null; });
    navigator.vibrate?.([200, 100, 200]);
  } else if (ad && $('#clock')) $('#clock').textContent = time(left(ad));
  if (today() !== day) { day = today(); if (!editing && !adding && !reporting) draw(); }
}, 1000);
setInterval(() => { if (!document.hidden) sync(); }, 5000);
setInterval(() => { if (copy && tab === 'plan' && !document.hidden && !/INPUT|SELECT/.test(document.activeElement?.tagName)) draw(); }, 20000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) sync(); }); addEventListener('online', sync);

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => { });
navigator.storage?.persist?.().catch(() => { });
open();
const asked = new URLSearchParams(location.hash.slice(1)), code = asked.get('pair');
if (planner) { $('#nav [data-tab=plan]').hidden = false; if (asked.get('tab') === 'plan') tab = 'plan'; }
if (code) { history.replaceState(null, '', location.pathname); if (copy && !state.gone) { draw(); sync().then(() => { if (state.gone) pair(code); }); } else pair(code); } else { draw(); sync(); }
