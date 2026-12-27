// Laat de app ook zonder internet openen. Online krijg je altijd de nieuwste bestanden.
const CACHE = 'ritme-7';
const FILES = ['./', 'css/style.css', 'js/app.js', 'js/dates.js', 'js/score.js', 'js/store.js', 'js/config.js', 'js/cloud.js', 'js/remote.js', 'js/notify.js', 'js/vendor/supabase.js', 'js/demo.js', 'js/views.js', 'manifest.webmanifest', 'icons/icon.svg', 'icons/icon-192.png',
  'fonts/marcellus-latin-400-normal.woff2', 'fonts/instrument-sans-latin-400-normal.woff2', 'fonts/instrument-sans-latin-500-normal.woff2', 'fonts/instrument-sans-latin-600-normal.woff2'];
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' }))))); });
self.addEventListener('activate', e => e.waitUntil(caches.keys()
  .then(keys => Promise.all(keys.filter(k => k.startsWith('ritme-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request, { cache: 'no-cache' }).then(response => {
    if (response.ok) { const copy = response.clone(); e.waitUntil(caches.open(CACHE).then(c => c.put(e.request, copy))); }
    return response;
  }).catch(async () => await caches.match(e.request) ?? (e.request.mode === 'navigate' ? await caches.match('./') : null) ?? Response.error()));
});
// Een push van een vriend. Altijd iets tonen: anders trekt iPhone de toestemming in.
self.addEventListener('push', e => {
  let push = {};
  try { push = e.data.json(); } catch { /* leeg bericht */ }
  e.waitUntil(self.registration.showNotification(push.title || 'Aurelius tribe', { body: push.body || 'Je hebt een push gekregen.', tag: push.id, icon: 'icons/icon-192.png' }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then(open => open[0] ? open[0].focus() : self.clients.openWindow('./')));
});
