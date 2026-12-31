// AI Content Detector - CSC3003S Capstone Project (2025)
// Authors: Meekaaeel Booley, Mubashir Dawood, Zubair Elliot

// Offline support. The build fills in SHELL with its own files, so every deploy installs a new worker.
const SHELL = __SHELL__;
const PREFIX = "aicd-shell-";
const CACHE = PREFIX + SHELL.join().split("").reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0, 0);

self.addEventListener("install", (event) => {
  self.skipWaiting();
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(SHELL)));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      // Only this worker's old caches: the downloaded model lives in another one.
      for (const key of await caches.keys()) if (key.startsWith(PREFIX) && key !== CACHE) await caches.delete(key);
      await self.clients.claim();
    })(),
  );
});

// A missing file is answered with index.html, which must never be stored as a script.
const isHtml = (res) => res.headers.get("content-type")?.includes("text/html") ?? false;

/** A failed cache write (quota) must not fail the request. */
function store(event, key, res) {
  const copy = res.clone();
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.put(key, copy))
      .catch((err) => console.warn("Not cached:", err)),
  );
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;

  if (request.mode === "navigate") {
    // Network first, so a new deploy shows up straight away.
    event.respondWith(
      fetch(request).then(
        (res) => {
          if (res.ok && isHtml(res)) store(event, "/", res);
          return res;
        },
        async (err) => {
          const cached = await caches.match("/", { cacheName: CACHE });
          if (cached) return cached;
          throw err;
        },
      ),
    );
  } else if (url.pathname.startsWith("/assets/") || SHELL.includes(url.pathname)) {
    // Hashed names never change, so the cached copy is always right.
    event.respondWith(
      (async () => {
        const cached = await caches.match(request, { cacheName: CACHE });
        if (cached) return cached;
        const res = await fetch(request);
        if (res.status === 200 && !isHtml(res)) store(event, request, res);
        return res;
      })(),
    );
  }
});
