// Abyssal System rules: same as the 2D version. Nothing derived is stored;
// derive() replays every day since the contract started.

export const pad2 = n => String(n).padStart(2, '0');
export const key = d => d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
export const parse = k => { const p = k.split('-').map(Number); return new Date(p[0], p[1] - 1, p[2]); };
export const addD = (k, n) => { const d = parse(k); d.setDate(d.getDate() + n); return key(d); };
export const today = () => key(new Date());
export const num = n => Math.round(n).toLocaleString('en-IN');
export const nice = k => parse(k).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
const hash = s => { let h = 7; for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; };
export const pick = (arr, seed) => arr[hash(seed) % arr.length];
export const cap = s => s.charAt(0).toUpperCase() + s.slice(1);

export const ZONES = [
  { name: 'Sunlight', rank: 'E', from: 0, to: 200 },
  { name: 'Twilight', rank: 'D', from: 200, to: 1000 },
  { name: 'Midnight', rank: 'C', from: 1000, to: 4000 },
  { name: 'Abyssal', rank: 'B', from: 4000, to: 6000 },
  { name: 'Hadal', rank: 'A', from: 6000, to: 11000 },
  { name: 'Leviathan', rank: 'S', from: 11000, to: 16000 },
];

// One armor tier per rank. Colours drive the stand-in Warden until the Tripo sets exist.
export const ARMOR = [
  { tier: 'I', name: 'Scrapdiver', zone: 0, cost: 0, head: .15, note: 'Salvaged plates bolted over a rubber suit.',
    plate: '#6b5a44', suit: '#1a1714', glow: '#7fe8ff', metal: .55, rough: .6 },
  { tier: 'II', name: 'Reefguard', zone: 1, cost: 300, note: 'Coral-hardened shell, light and fast.',
    plate: '#2f6f73', suit: '#0f1d20', glow: '#5dffd9', metal: .35, rough: .5 },
  { tier: 'III', name: 'Lanternbearer', zone: 2, cost: 700, note: 'Anglerfish hide with a living lure on the crest.',
    plate: '#2b2f3a', suit: '#0c0e14', glow: '#ffb347', metal: .5, rough: .45 },
  { tier: 'IV', name: 'Megalodon Plate', zone: 3, cost: 1400, note: 'Tooth-edged plate cut from a Gate boss.',
    plate: '#7c8890', suit: '#151a1d', glow: '#e8f6ff', metal: .75, rough: .35 },
  { tier: 'V', name: 'Trenchborn', zone: 4, cost: 2400, note: 'Pressure-forged black steel from the Hadal deep.',
    plate: '#1c1a24', suit: '#08080c', glow: '#b18cff', metal: .85, rough: .3 },
  { tier: 'VI', name: 'Leviathan Regalia', zone: 5, cost: 4000, note: 'Scales of the thing at the bottom. It wants them back.',
    plate: '#3a0f14', suit: '#0b0405', glow: '#ff4a2a', metal: .7, rough: .3 },
  { tier: 'VII', name: 'Abyssal Monarch', zone: 5, cost: 6000, streak: 100, note: 'Worn by the one the deep obeys.',
    plate: '#0f1622', suit: '#05070b', glow: '#5fe6ff', metal: .8, rough: .3 },
];

export const STATS = { STR: 'Strength', INT: 'Intellect', CRF: 'Craft', VOI: 'Voice', PRS: 'Pressure' };
export const MONSTERS = ['the Megalodon', 'a Mosasaur', 'a Plesiosaur pod', 'Moby Dick', 'a merfolk war band'];
export const STARTER = [
  { id: 'dsa', name: 'Solve DSA problems', target: 3, unit: 'problems', stat: 'INT', xp: 25 },
  { id: 'build', name: 'Project work', target: 120, unit: 'min', stat: 'CRF', xp: 30 },
  { id: 'body', name: 'Workout', target: 30, unit: 'min', stat: 'STR', xp: 20 },
  { id: 'voice', name: 'Record or edit content', target: 1, unit: 'session', stat: 'VOI', xp: 20 },
];
// Ready-made daily quests for the setup screen (the family setup starts from these).
export const QUEST_PRESETS = [
  { cat: 'Study', quests: [
    { id: 'study', name: 'Study session', target: 60, unit: 'min', stat: 'INT', xp: 25 },
    { id: 'read', name: 'Read', target: 20, unit: 'pages', stat: 'INT', xp: 20 },
    { id: 'revise', name: 'Revise notes', target: 30, unit: 'min', stat: 'INT', xp: 20 },
    { id: 'homework', name: 'Finish homework', target: 1, unit: 'session', stat: 'INT', xp: 20 }] },
  { cat: 'Work', quests: [
    { id: 'deepwork', name: 'Focused work', target: 120, unit: 'min', stat: 'CRF', xp: 30 },
    { id: 'inbox', name: 'Clear messages and email', target: 1, unit: 'session', stat: 'CRF', xp: 15 },
    { id: 'plan', name: 'Plan tomorrow', target: 1, unit: 'session', stat: 'CRF', xp: 10 }] },
  { cat: 'Fitness', quests: [
    { id: 'body', name: 'Workout', target: 30, unit: 'min', stat: 'STR', xp: 20 },
    { id: 'walk', name: 'Walk', target: 6000, unit: 'steps', stat: 'STR', xp: 20 },
    { id: 'yoga', name: 'Stretch or yoga', target: 15, unit: 'min', stat: 'STR', xp: 15 },
    { id: 'water', name: 'Drink water', target: 8, unit: 'glasses', stat: 'STR', xp: 10 }] },
  { cat: 'Home', quests: [
    { id: 'cook', name: 'Cook a meal', target: 1, unit: 'times', stat: 'CRF', xp: 15 },
    { id: 'clean', name: 'Clean one room', target: 1, unit: 'times', stat: 'CRF', xp: 15 },
    { id: 'plants', name: 'Water the plants', target: 1, unit: 'times', stat: 'CRF', xp: 10 }] },
  { cat: 'Mind', quests: [
    { id: 'meditate', name: 'Meditate or pray', target: 10, unit: 'min', stat: 'INT', xp: 15 },
    { id: 'journal', name: 'Write a journal entry', target: 1, unit: 'times', stat: 'VOI', xp: 15 },
    { id: 'nophone', name: 'Phone-free hour', target: 60, unit: 'min', stat: 'INT', xp: 20 }] },
  { cat: 'Creative', quests: [
    { id: 'music', name: 'Practise an instrument', target: 30, unit: 'min', stat: 'VOI', xp: 20 },
    { id: 'draw', name: 'Draw or paint', target: 30, unit: 'min', stat: 'VOI', xp: 20 },
    { id: 'voice', name: 'Record or edit content', target: 1, unit: 'session', stat: 'VOI', xp: 20 }] },
  { cat: 'Coding', quests: [
    { id: 'dsa', name: 'Solve DSA problems', target: 3, unit: 'problems', stat: 'INT', xp: 25 },
    { id: 'build', name: 'Project work', target: 120, unit: 'min', stat: 'CRF', xp: 30 }] },
];
export const UNITS = ['min', 'times', 'pages', 'problems', 'session', 'steps', 'glasses', 'km'];
// How much one + press adds: 15 for minutes, about a tenth for big counts like steps, else 1.
export const stepFor = q => q.unit === 'min' ? 15 : q.target >= 100 ? Math.max(1, Math.round(q.target / 10)) : 1;

export const PROOF = {
  code: 'Code commits', shot: 'Screenshot', quiz: 'Study quiz', photo: 'Photo', report: 'Written report',
};

export const LINES = {
  fresh: ['Your training has been issued. Fail it, and the chains on one of my prisoners will slip. It will know whose light to follow.',
    'Something in the trench moved last night. Finish your training before it moves again.',
    'Your quests are posted. I will not warn you twice. The deep does not forgive, and neither do I.'],
  part: ['The chains are holding. Barely. I can hear something testing them.',
    'Half-finished work is how wardens die down here. Keep going.',
    'Progress logged. Something below you is still awake.'],
  done: ['The seals hold. Tonight, nothing hunts you. Rest, Warden.',
    'Every prisoner sleeps. Listen to the quiet. It does not last.',
    'Training complete. The things below felt that. They are a little afraid of you now.'],
  dive: ['Lamp on. Breathe slow. Whatever you hear out there, keep working.',
    'You are below the reach of the sun. Do not look up until it is done.',
    'Pressure rising. Hull holding. Eyes on the work, not on the dark.'],
};

export const zoneOf = d => { for (let i = ZONES.length - 1; i >= 0; i--) if (d >= ZONES[i].from) return i; return 0; };

// Dives count only once judged as passed (or old dives with no judgment field).
const counts = v => !v.status || v.status === 'passed';

export function dayProgress(day, qs) {
  const dv = day && day.dives ? Object.values(day.dives).filter(counts) : [];
  const prog = {};
  qs.forEach(q => {
    prog[q.id] = Math.max(0, (day && day.manual && +day.manual[q.id] || 0) +
      dv.filter(v => v.qid === q.id).reduce((a, v) => a + (+v.min || 0), 0));
  });
  return { prog, dv };
}

export function derive(S) {
  const w = S.warden, t = today();
  let since = w.since || t; if (since > t) since = t;
  const evDone = {};
  Object.values(S.events || {}).forEach(e => { if (e && e.done && e.date) evDone[e.date] = (evDone[e.date] || 0) + 1; });
  let depth = 0, streak = 0, best = 0, chain = 0, pen = null, diveMin = 0, cleared = 0, pearls = 0, T = null;
  const pts = { STR: 0, INT: 0, CRF: 0, VOI: 0 }, status = {}, breaches = [];
  for (let d = since, g = 0; d <= t && g < 2000; d = addD(d, 1), g++) {
    const day = S.days[d], qs = (day && day.quests) || w.dailies || [];
    const { prog, dv } = dayProgress(day, qs);
    const done = qs.filter(q => prog[q.id] >= q.target), all = qs.length > 0 && done.length === qs.length;
    const dm = dv.reduce((a, v) => a + (+v.min || 0), 0), longest = dv.reduce((a, v) => Math.max(a, +v.min || 0), 0);
    let xp = done.reduce((a, q) => a + (+q.xp || 0), 0) + Math.floor(dm / 4) + (evDone[d] || 0) * 15;
    pearls += done.length * 10 + Math.floor(dm / 10) + (evDone[d] || 0) * 5;
    done.forEach(q => { if (q.stat in pts) pts[q.stat]++; });
    diveMin += dm;
    const todaysPen = pen;
    if (pen) { if (longest >= 45) { xp += 50; pen.result = 'sealed'; } else if (d < t) { xp -= 150; pen.result = 'rampage'; } else pen.result = 'open'; }
    let next = null;
    if (all) { streak++; best = Math.max(best, streak); cleared++; chain = 0; xp += 30 + Math.min(streak * 2, 30); pearls += 15; status[d] = 'cleared'; }
    else if (d < t) { streak = 0; chain++; xp -= 200; status[d] = 'breach'; next = { date: d, monster: chain >= 3 ? 'the Leviathan' : pick(MONSTERS, d), result: null }; breaches.push(next); }
    else status[d] = 'open';
    depth = Math.max(0, depth + xp);
    if (d === t) T = { qs, prog, done, all, dm, longest, pen: todaysPen, xp };
    pen = next;
  }
  const zi = zoneOf(depth);
  pearls = Math.max(0, pearls - (w.spent || 0));
  return { depth, lv: Math.floor(depth / 250) + 1, lvPct: (depth % 250) / 250, zi, zone: ZONES[zi],
    streak, best, cleared, diveMin, pts, pearls, status, breaches, since, T };
}

export function envAt(d) {
  const tC = d <= 100 ? 27 : d <= 1000 ? 4 + 23 * Math.exp(-(d - 100) / 250) : 1.6 + 3 * Math.exp(-(d - 1000) / 1500);
  return { p: 1 + d / 10.08, tC };
}
