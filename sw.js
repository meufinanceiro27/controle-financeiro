// Faz o app abrir sem internet. Ao mudar o app, aumente a versão.
const V = 'financeiro-v4';
const ARQ = ['./', 'index.html', 'app.css', 'config.js', 'nuvem.js', 'app.js', 'manifest.json', 'icon-192.png', 'icon-512.png'];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(V).then(c => c.addAll(ARQ.map(a => new Request(a, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('financeiro-') && k !== V).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(V).then(async c => (await c.match(e.request, { ignoreSearch: true })) || fetch(e.request)));
});
self.addEventListener('push', e => {
  let a = {}; try { a = e.data.json(); } catch (x) {}
  e.waitUntil(self.registration.showNotification(a.titulo || 'Controle Financeiro', { body: a.texto || 'Você tem conta para pagar.', tag: a.marca, icon: 'icon-192.png', data: 1 }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(l => l.length ? l[0].focus() : self.clients.openWindow('./')));
});
