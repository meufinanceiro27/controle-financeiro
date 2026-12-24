// Faz o app abrir sem internet. Ao mudar o app, aumente a versão.
const V = 'financeiro-v5';
const ARQ = ['./', 'index.html', 'app.css', 'config.js', 'nuvem.js', 'relatorio.js', 'app.js', 'manifest.json', 'icon-192.png', 'icon-512.png'];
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
  e.waitUntil(self.registration.showNotification(a.titulo || 'Controle Financeiro', { body: a.texto || 'Você tem conta para pagar.', tag: a.marca, icon: 'icon-192.png', data: a.abrir || '' }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = new URL('./' + (e.notification.data === '#semana' ? '#semana' : ''), self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then(async l => { if (!l.length) return self.clients.openWindow(url); if (url.endsWith('#semana')) await l[0].navigate(url).catch(() => {}); return l[0].focus(); }));
});
