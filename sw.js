const CACHE_NAME = 'mj-public-v18.4';
const PRECACHE_URLS = [
  './',
  './index.html',
  './astrologer-dp.jpg?v=18.4',
  './icon-192.png?v=18.4',
  './icon-512.png?v=18.4',
  './icon-round-192.png?v=18.4',
  './icon-round-512.png?v=18.4',
  './assets/poster-studio-v18.3.js?v=18.4',
  './assets/art/rasi_01_mesham.jpg?v=18.3',
  './assets/art/rasi_02_rishabam.jpg?v=18.3',
  './assets/art/rasi_03_mithunam.jpg?v=18.3',
  './assets/art/rasi_04_kadagam.jpg?v=18.3',
  './assets/art/rasi_05_simmam.jpg?v=18.3',
  './assets/art/rasi_06_kanni.jpg?v=18.3',
  './assets/art/rasi_07_thulam.jpg?v=18.3',
  './assets/art/rasi_08_viruchigam.jpg?v=18.3',
  './assets/art/rasi_09_dhanusu.jpg?v=18.3',
  './assets/art/rasi_10_makaram.jpg?v=18.3',
  './assets/art/rasi_11_kumbam.jpg?v=18.3',
  './assets/art/rasi_12_meenam.jpg?v=18.3',
  './assets/art/temple_sun.jpg?v=18.3',
  './assets/art/temple_mon.jpg?v=18.3',
  './assets/art/temple_tue.jpg?v=18.3',
  './assets/art/temple_wed.jpg?v=18.3',
  './assets/art/temple_thu.jpg?v=18.3',
  './assets/art/temple_fri.jpg?v=18.3',
  './assets/art/temple_sat.jpg?v=18.3'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_URLS).catch(() => {}))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  event.respondWith(
    fetch(event.request).catch(() => caches.match(event.request))
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const data = event.notification.data || {};
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
      if (clients.length > 0) {
        const c = clients[0];
        c.focus();
        if (data.sid) c.postMessage({ type: 'MJ_OPEN_INCOMING_CALL', sid: data.sid });
        if (data.openPosters || (data.url && data.url.indexOf('posters=1') !== -1)) {
          c.postMessage({ type: 'MJ_OPEN_POSTERS', tab: 'special' });
        }
        return;
      }
      return self.clients.openWindow(data.url || './?posters=1');
    })
  );
});
