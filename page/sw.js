// Keeps the page itself on the phone, so it opens without a signal.
// The hub puts a mark of all files in place of VERSION. When one changes, the phone fetches the whole set again, so it never mixes old and new files.
const NAME = 'quests-VERSION', FILES = ['./', 'app.js', 'crdt.js', 'model.js', 'rules.js', 'style.css', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png'/* PLUS */];
self.addEventListener('install', e => e.waitUntil(caches.open(NAME).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n !== NAME).map(n => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/setup')) return;
  e.respondWith(caches.open(NAME).then(c => c.match(e.request, { ignoreSearch: true })).then(old => old || fetch(e.request)));
});
