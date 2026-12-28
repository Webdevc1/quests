const $ = s => document.querySelector(s), esc = v => String(v ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
if (location.hash.length > 9) { sessionStorage.setItem('setup', location.hash.slice(1)); history.replaceState(null, '', location.pathname); }
const key = sessionStorage.getItem('setup') || '';
async function ask(what, body = {}) { const r = await fetch('/setup/' + what, { method: 'POST', headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); const j = await r.json(); if (!r.ok) throw new Error(j.error); return j; }
const ago = t => { const m = (Date.now() / 1000 - t) / 60; return !t ? 'never used' : m < 2 ? 'here now' : m < 90 ? `${Math.round(m)} minutes ago` : m < 2880 ? `${Math.round(m / 60)} hours ago` : `${Math.round(m / 1440)} days ago`; };
const STEPS = {
  none: ['Do this once', 'Your phone needs a safe way to this laptop, also when you\'re out. Tailscale does that, and it\'s free for personal use.', ['Close this and double-click <code>phone-anywhere.bat</code>. It installs Tailscale and asks you to sign in.', 'Install the Tailscale app on your phone and sign in with the same account.', 'Come back here.']],
  out: ['Tailscale isn\'t signed in', '', ['Double-click <code>phone-anywhere.bat</code> and sign in.', 'Come back here.']],
  off: ['One more step', 'Tailscale runs, but it doesn\'t share the quests yet.', ['Double-click <code>phone-anywhere.bat</code>. If a page opens, press the button that enables it.', 'Come back here.']],
};
let last = '', shown = null;
async function look() {
  let r; try { r = await ask('look'); } catch (e) { $('#side').innerHTML = `<p class="warn">${esc(e.message)}</p>`; return; }
  const now = JSON.stringify(r.people.map(p => [p.id, p.name, p.devices.map(d => [d.id, ago(d.seen)])])) + r.state; if (now === last) return; last = now;
  $('#people').innerHTML = r.people.map(p => `<div class="who2"><div class="row"><b>${esc(p.name)}</b><button class="b${r.state === 'on' ? ' main' : ''}" data-code="${esc(p.id)}" data-name="${esc(p.name)}"${r.state === 'on' ? '' : ' disabled'}>Connect a phone</button></div>${p.devices.map(d => `<div class="dev"><span>${esc(d.name)}, ${ago(d.seen)}</span>${/laptop|Alcom/.test(d.name) ? '' : `<button class="b quiet" data-forget="${esc(d.id)}">Disconnect</button>`}</div>`).join('')}</div>`).join('');
  if (r.state !== 'on') { const [h, p, steps] = STEPS[r.state]; $('#side').innerHTML = `<h2 style="margin-top:0">${h}</h2><p class="soft">${p}</p><ol>${steps.map(s => `<li>${s}</li>`).join('')}</ol>`; shown = null; }
  else if (!shown) $('#side').innerHTML = '<h2 style="margin-top:0">Ready</h2><p class="soft">Press <b>Connect a phone</b> next to a name. The phone needs the Tailscale app, signed in to your account or invited to it.</p>';
}
document.addEventListener('click', async e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.code) {
    const r = await ask('code', { person: b.dataset.code }), n = r.qr.length; shown = b.dataset.code;
    $('#side').innerHTML = `<svg id="qr" viewBox="0 0 ${n} ${n}" shape-rendering="crispEdges" role="img" aria-label="Code to scan"><path d="${r.qr.map((row, y) => row.map((v, x) => v ? `M${x} ${y}h1v1h-1z` : '').join('')).join('')}"/></svg><h2>${esc(b.dataset.name)}: scan this</h2><p class="soft">Then open the browser's menu and choose <b>Add to Home screen</b>. The code works once, for ten minutes.</p>`;
  }
  if (b.dataset.forget) { if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Really?'; return; } await ask('forget', { device: b.dataset.forget }); last = ''; look(); }
});
$('#new').addEventListener('submit', async e => { e.preventDefault(); const n = $('#name').value.trim(); if (!n) return; $('#name').value = ''; await ask('person', { name: n }); look(); });
look(); setInterval(look, 4000);
