const MJ_CACHE_NAME = "astro-murugesan-public-react-v14.0";
const CORE_URLS = [
  "./",
  "./index.html",
  "./manifest.json",
  "./icon-192.png",
  "./icon-512.png",
  "./astrologer-dp.jpg",
  "./webrtc-voice.js"
];

self.addEventListener("install", (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(MJ_CACHE_NAME).then((cache) =>
      Promise.all(CORE_URLS.map((u) => fetch(u, { cache: "no-store" }).then((r) => r && r.ok ? cache.put(u, r) : null).catch(() => {})))
    )
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== MJ_CACHE_NAME).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  const url = event.request.url || "";
  if (url.includes("firestore.googleapis.com") || url.includes("workers.dev")) return;
  const clean = url.split("?")[0];
  if (event.request.mode === "navigate" || clean.endsWith("/") || clean.endsWith(".html") || clean.endsWith(".js") || clean.endsWith(".css")) {
    event.respondWith(
      fetch(event.request, { cache: "no-store" }).then((resp) => {
        if (resp && resp.status === 200) {
          const clone = resp.clone();
          caches.open(MJ_CACHE_NAME).then((c) => c.put(event.request, clone));
        }
        return resp;
      }).catch(() => caches.match(event.request, { ignoreSearch: true }))
    );
    return;
  }
  event.respondWith(
    caches.match(event.request).then((cached) => cached || fetch(event.request))
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const d = (event.notification && event.notification.data) ? event.notification.data : {};
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clients) => {
      if (clients.length > 0) {
        const c = clients[0];
        if (d.openIncomingCall) {
          try { c.postMessage({ type: "MJ_OPEN_INCOMING_CALL", sid: d.sid || "" }); } catch (_) {}
        }
        return c.focus();
      }
      return self.clients.openWindow("./index.html");
    })
  );
});
