const CACHE_NAME = "rocky-dashboard-v1";
const SHELL = [
  "/rocky-dashboard/",
  "/rocky-dashboard/index.html",
  "/rocky-dashboard/manifest.webmanifest",
  "/rocky-dashboard/icon.svg",
  "/rocky-dashboard/icon-192.png",
  "/rocky-dashboard/icon-512.png",
  "/rocky-dashboard/maskable-icon-512.png",
  "/rocky-dashboard/apple-touch-icon.png",
];

function putIfOk(request, response) {
  if (!response || !response.ok) return response;
  const copy = response.clone();
  caches.open(CACHE_NAME).then((cache) => {
    cache.put(request, copy);
    const url = new URL(request.url);
    if (url.pathname === "/rocky-dashboard/" || url.pathname.endsWith("/index.html")) {
      cache.put("/rocky-dashboard/index.html", response.clone());
      cache.put("/rocky-dashboard/", response.clone());
    }
  });
  return response;
}

self.addEventListener("message", (event) => {
  if (event.data?.type === "SKIP_WAITING") self.skipWaiting();
});

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(SHELL))
      .then(() => self.skipWaiting())
      .catch(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || !url.pathname.startsWith("/rocky-dashboard/")) return;

  if (request.mode === "navigate" || url.pathname === "/rocky-dashboard/" || url.pathname.endsWith("/index.html")) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      const cached = await cache.match(request) || await cache.match("/rocky-dashboard/index.html") || await cache.match("/rocky-dashboard/");
      try {
        const response = await fetch(request, { cache: "no-store" });
        if (response.ok) return putIfOk(request, response);
      } catch {
        /* use last good shell */
      }
      if (cached) return cached;
      return fetch(request);
    })());
    return;
  }

  event.respondWith(
    fetch(request)
      .then((response) => putIfOk(request, response))
      .catch(() => caches.match(request))
  );
});
