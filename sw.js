/* ============================================================
KIDULTIA — Service Worker
・静的アセットはキャッシュ優先、ページ(HTML)はネットワーク優先
  ＋失敗時にキャッシュへフォールバック（主要ページは事前キャッシュ）
・プッシュ通知の受信ハンドラの土台を含む
  ※外部プッシュサービス（OneSignal等）を導入する場合は、
    サービス指定の Service Worker への差し替え／統合が必要
    （アカウント登録・初期化スニペットは親側で実施）
============================================================ */
var CACHE_NAME = "kidultia-v2-21";
var PRECACHE_URLS = [
  "/",
  "/goods/",
  "/news/",
  "/retail/",
  "/calendar/",
  "/maker/",
  "/business/",
  "/assets/site.css",
  "/assets/site.js",
  "/assets/thumb.js",
  "/assets/data.js",
  "/assets/hero-photo.jpg",
  "/icon.webp",
  "/assets/icons/icon-192.png",
  "/assets/icons/icon-512.png",
  "/manifest.webmanifest"
];

self.addEventListener("install", function (event) {
  event.waitUntil(
    caches.open(CACHE_NAME).then(function (cache) {
      return cache.addAll(PRECACHE_URLS);
    }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener("activate", function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (key) {
        if (key !== CACHE_NAME) return caches.delete(key);
      }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener("fetch", function (event) {
  var req = event.request;
  if (req.method !== "GET") return;
  var url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // ページ遷移: ネットワーク優先、失敗時はキャッシュ（なければトップ）
  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req).then(function (res) {
        var copy = res.clone();
        caches.open(CACHE_NAME).then(function (cache) { cache.put(req, copy); });
        return res;
      }).catch(function () {
        return caches.match(req, { ignoreSearch: true }).then(function (hit) {
          return hit || caches.match("/");
        });
      })
    );
    return;
  }

  // 静的アセット: キャッシュ優先、なければ取得してキャッシュ
  event.respondWith(
    caches.match(req, { ignoreSearch: true }).then(function (hit) {
      if (hit) return hit;
      return fetch(req).then(function (res) {
        if (res && res.status === 200) {
          var copy = res.clone();
          caches.open(CACHE_NAME).then(function (cache) { cache.put(req, copy); });
        }
        return res;
      });
    })
  );
});

/* ---------- プッシュ通知（土台） ---------- */
self.addEventListener("push", function (event) {
  var data = {};
  if (event.data) {
    try { data = event.data.json(); }
    catch (e) { data = { body: event.data.text() }; }
  }
  var title = data.title || "KIDULTIA";
  var options = {
    body: data.body || "新しい発売情報・記事のお知らせです。",
    icon: "/assets/icons/icon-192.png",
    badge: "/assets/icons/icon-192.png",
    data: { url: data.url || "/" }
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener("notificationclick", function (event) {
  event.notification.close();
  var url = (event.notification.data && event.notification.data.url) || "/";
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(function (list) {
      for (var i = 0; i < list.length; i++) {
        if (list[i].url.indexOf(url) >= 0 && "focus" in list[i]) return list[i].focus();
      }
      if (self.clients.openWindow) return self.clients.openWindow(url);
    })
  );
});
