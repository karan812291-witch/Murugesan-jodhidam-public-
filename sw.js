const MJ_CACHE_NAME = "murugesan-jodhidam-public-v11.0";
const MJ_PRECACHE_URLS = [
  "./",
  "./index.html",
  "./unlocked.html",
  "./master.html",
  "./manifest.json",
  "./manifest-master.json",
  "./icon-192.png",
  "./icon-512.png",
  "./astrologer-dp.jpg",
  "./webrtc-voice.js",
  "./public-live-connect.js",
  "./icon-round-192.png",
  "./icon-round-512.png",
  "./screenshot-mobile.png",
  "./screenshot-wide.png"
];

self.addEventListener("message", function(event) {
  if (event.data && event.data.type === "SKIP_WAITING") {
    self.skipWaiting();
  }
});

self.addEventListener("install", function(event) {
  event.waitUntil(
    caches.open(MJ_CACHE_NAME).then(function(cache) {
      return Promise.all(
        MJ_PRECACHE_URLS.map(function(u) {
          return fetch(u, { cache: "no-store" }).then(function(r) {
            if (r && r.ok) return cache.put(u, r);
          }).catch(function() {});
        })
      );
    }).then(function() {
      return self.skipWaiting();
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

function mjIsHtmlRequest(request) {
  const url = request.url || "";
  return request.mode === "navigate" || url.endsWith("/") || url.endsWith(".html") || url.includes(".html?");
}

function mjFallbackHtmlPath(url) {
  if (url && url.includes("master.html")) return "./master.html";
  if (url && url.includes("unlocked.html")) return "./unlocked.html";
  return "./index.html";
}

function mjFastStaleWhileRevalidateHtml(request) {
  return caches.open(MJ_CACHE_NAME).then(function(cache) {
    const fallbackPath = mjFallbackHtmlPath(request.url || "");
    return cache.match(request, { ignoreSearch: true }).then(function(cached) {
      const networkPromise = fetch(request, { cache: "no-store" })
        .then(function(resp) {
          if (resp && resp.status === 200 && (resp.type === "basic" || resp.type === "cors")) {
            cache.put(fallbackPath, resp.clone()).catch(function() {});
            cache.put(request, resp.clone()).catch(function() {});
          }
          return resp;
        })
        .catch(function() {
          return cached || cache.match(fallbackPath);
        });
      return cached || networkPromise;
    });
  });
}

self.addEventListener("fetch", function(event) {
  if (event.request.method !== "GET") return;
  const url = event.request.url || "";
  if (url.includes("firestore.googleapis.com") || url.includes("generativelanguage.googleapis.com") || url.includes("emailjs.com")) return;

  if (mjIsHtmlRequest(event.request)) {
    event.respondWith(mjFastStaleWhileRevalidateHtml(event.request));
    return;
  }

  event.respondWith(
    caches.open(MJ_CACHE_NAME).then(function(cache) {
      return cache.match(event.request).then(function(cached) {
        const networkPromise = fetch(event.request).then(function(resp) {
          if (resp && resp.status === 200 && (resp.type === "basic" || resp.type === "cors")) {
            cache.put(event.request, resp.clone()).catch(function() {});
          }
          return resp;
        }).catch(function() {
          return cached || caches.match(mjFallbackHtmlPath(url));
        });
        return cached || networkPromise;
      });
    })
  );
});

self.addEventListener("sync", function(event) {
  if (event.tag === "mj-bg-sync") {
    event.waitUntil(Promise.resolve());
  }
});

self.addEventListener("periodicsync", function(event) {
  if (event.tag === "mj-panchangam-refresh") {
    event.waitUntil(
      caches.open(MJ_CACHE_NAME).then(function(cache) {
        return cache.add("./manifest.json").catch(function() {});
      })
    );
  }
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
      icon: "./icon-192.png",
      badge: "./icon-192.png"
    })
  );
});

self.addEventListener("notificationclick", function(event) {
  event.notification.close();
  const d = (event.notification && event.notification.data) ? event.notification.data : {};
  const openOffer = !!d.openOffer;
  const openMasterAdvisor = !!d.openMasterAdvisor;
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(function(clientList) {
      if (openMasterAdvisor) {
        const masterClient = clientList.find(function(c) { return c.url && c.url.includes("master.html"); }) || clientList[0];
        if (masterClient) {
          try { masterClient.postMessage({ type: "MJ_OPEN_MASTER_ADVISOR" }); } catch (e) {}
          return masterClient.focus();
        }
        return self.clients.openWindow("./master.html");
      }
      if (clientList.length > 0) {
        const c = clientList[0];
        if (d.openIncomingCall && typeof c.postMessage === "function") {
          try { c.postMessage({ type: "MJ_OPEN_INCOMING_CALL", sid: d.sid || "" }); } catch (e) {}
        }
        if (openOffer && typeof c.postMessage === "function") {
          try { c.postMessage({ type: "MJ_OPEN_OFFER_FROM_NOTIF" }); } catch (e) {}
        }
        return c.focus();
      }
      return self.clients.openWindow("./index.html");
    })
  );
});
