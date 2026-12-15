const MJ_CACHE_NAME = "murugesan-jodhidam-public-v12.0";
const MJ_PRECACHE_URLS = [
  "./",
  "./index.html",
  "./manifest.json",
  "./icon-192.png",
  "./icon-512.png",
  "./astrologer-dp.jpg",
  "./webrtc-voice.js",
  "./public-live-connect.js"
];

self.addEventListener("message", function(event) {
  if (event.data && event.data.type === "SKIP_WAITING") {
    self.skipWaiting();
  }
});

self.addEventListener("install", function(event) {
  self.skipWaiting();
  event.waitUntil(
    caches.open(MJ_CACHE_NAME).then(function(cache) {
      return Promise.all(
        MJ_PRECACHE_URLS.map(function(u) {
          return fetch(u, { cache: "no-store" }).then(function(r) {
            if (r && r.ok) return cache.put(u, r);
          }).catch(function() {});
        })
      );
    })
  );
});

self.addEventListener("activate", function(event) {
  event.waitUntil(
    caches.keys().then(function(keys) {
      return Promise.all(
        keys.filter(function(k) { return k !== MJ_CACHE_NAME; }).map(function(k) { return caches.delete(k); })
      );
    }).then(function() {
      return self.clients.claim();
    })
  );
});

function mjIsDynamicAsset(request) {
  const url = (request.url || "").split("?")[0];
  return request.mode === "navigate" || url.endsWith("/") || url.endsWith(".html") || url.endsWith(".js") || url.endsWith(".css");
}

self.addEventListener("fetch", function(event) {
  if (event.request.method !== "GET") return;
  const url = event.request.url || "";
  if (url.includes("firestore.googleapis.com") || url.includes("generativelanguage.googleapis.com") || url.includes("emailjs.com")) return;

  if (mjIsDynamicAsset(event.request)) {
    // NETWORK-FIRST with 3s timeout so users ALWAYS get the latest UI immediately!
    event.respondWith(
      caches.open(MJ_CACHE_NAME).then(function(cache) {
        const net = fetch(event.request, { cache: "no-store" }).then(function(resp) {
          if (resp && resp.status === 200 && (resp.type === "basic" || resp.type === "cors")) {
            cache.put(event.request, resp.clone()).catch(function() {});
          }
          return resp;
        });
        const timeout = new Promise(function(_, reject) { setTimeout(reject, 3000); });
        return Promise.race([net, timeout]).catch(function() {
          return cache.match(event.request, { ignoreSearch: true }).then(function(c) {
            return c || cache.match("./index.html");
          });
        });
      })
    );
    return;
  }

  event.respondWith(
    caches.open(MJ_CACHE_NAME).then(function(cache) {
      return cache.match(event.request).then(function(cached) {
        const net = fetch(event.request).then(function(resp) {
          if (resp && resp.status === 200 && (resp.type === "basic" || resp.type === "cors")) {
            cache.put(event.request, resp.clone()).catch(function() {});
          }
          return resp;
        }).catch(function() { return cached; });
        return cached || net;
      });
    })
  );
});

self.addEventListener("push", function(event) {
  let payload = { title: "முருகேசன் ஜோதிடம்", body: "புதிய தகவல் உள்ளது" };
  try {
    if (event.data) {
      const parsed = event.data.json();
      payload.title = parsed.title || payload.title;
      payload.body = parsed.body || payload.body;
    }
  } catch (e) {
    if (event.data) payload.body = event.data.text();
  }
  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      icon: "./astrologer-dp.jpg",
      badge: "./icon-192.png",
      vibrate: [300, 150, 300]
    })
  );
});

self.addEventListener("notificationclick", function(event) {
  event.notification.close();
  const d = (event.notification && event.notification.data) ? event.notification.data : {};
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(function(clientList) {
      if (clientList.length > 0) {
        const c = clientList[0];
        if (d.openIncomingCall && typeof c.postMessage === "function") {
          try { c.postMessage({ type: "MJ_OPEN_INCOMING_CALL", sid: d.sid || "" }); } catch (e) {}
        }
        return c.focus();
      }
      return self.clients.openWindow("./index.html");
    })
  );
});
