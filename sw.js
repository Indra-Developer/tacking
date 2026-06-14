// Zigzex Premium Service Worker
// Version updated to remove old styles.css cache

const CACHE_NAME = "zigzex-premium-cache-v2";

const STATIC_ASSETS = [
  "/",
  "/driver.html",
  "/track.html",
  "/login.html",
  "/admin.html",
  "/manifest.json",
  "/firebase-config.js",
  "/auth.js",
  "/map.js",
  "/icon-192.png",
  "/icon-512.png"
];

// Install new service worker
self.addEventListener("install", (event) => {
  self.skipWaiting();

  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(STATIC_ASSETS).catch(() => {
        // If some optional files like icons are missing, app should still work
        return Promise.resolve();
      });
    })
  );
});

// Activate and delete old caches
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames.map((cacheName) => {
          if (cacheName !== CACHE_NAME) {
            return caches.delete(cacheName);
          }
        })
      );
    }).then(() => {
      return self.clients.claim();
    })
  );
});

// Smart fetch strategy
self.addEventListener("fetch", (event) => {
  const request = event.request;

  if (request.method !== "GET") {
    return;
  }

  const requestUrl = new URL(request.url);

  // Do not cache Firebase realtime/database/auth API calls
  if (
    requestUrl.hostname.includes("firebaseio.com") ||
    requestUrl.hostname.includes("googleapis.com") ||
    requestUrl.hostname.includes("identitytoolkit.googleapis.com") ||
    requestUrl.hostname.includes("securetoken.googleapis.com")
  ) {
    event.respondWith(fetch(request));
    return;
  }

  // HTML pages: network first, fallback to cache
  if (request.headers.get("accept")?.includes("text/html")) {
    event.respondWith(
      fetch(request)
        .then((networkResponse) => {
          const copy = networkResponse.clone();

          caches.open(CACHE_NAME).then((cache) => {
            cache.put(request, copy);
          });

          return networkResponse;
        })
        .catch(() => caches.match(request))
    );

    return;
  }

  // Other static files: cache first, update in background
  event.respondWith(
    caches.match(request).then((cachedResponse) => {
      const fetchPromise = fetch(request)
        .then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200) {
            const copy = networkResponse.clone();

            caches.open(CACHE_NAME).then((cache) => {
              cache.put(request, copy);
            });
          }

          return networkResponse;
        })
        .catch(() => cachedResponse);

      return cachedResponse || fetchPromise;
    })
  );
});