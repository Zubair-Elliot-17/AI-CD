// AI Content Detector - CSC3003S Capstone Project (2025)
// Authors: Meekaaeel Booley, Mubashir Dawood, Zubair Elliot

// Offline support. The build fills in these lists with its own files, so every deploy installs a new worker.
const SHELL = __SHELL__;
const ASSETS = __ASSETS__;
// One cache for every build, so assets that didn't change stay offline. The downloaded model lives in another.
const CACHE = "aicd-shell";

/** A file's name without its build hash, to match it with its replacement. */
const stem = (path) => path.replace(/-[\w-]{8}(?=\.\w+$)/, "");

self.addEventListener("install", (event) => {
  self.skipWaiting();
  event.waitUntil(precache());
});

/** The shell, plus the new version of anything this visitor has already used (model worker, runtime, parsers). */
async function precache() {
  const cache = await caches.open(CACHE);
  const used = new Set((await cache.keys()).map((r) => stem(new URL(r.url).pathname)));
  // "/" goes last, so the cached page never points at files that aren't there yet.
  const wanted = new Set([...ASSETS.filter((a) => used.has(stem(a))), ...SHELL.filter((p) => p !== "/"), "/"]);
  const fetched = await Promise.all(
    [...wanted].map(async (path) => {
      if (path.startsWith("/assets/") && (await cache.match(path))) return null;
      const res = await fetch(path);
      if (!res.ok || (path !== "/" && isHtml(res))) throw new Error(`Can't cache ${path}`);
      return [path, res];
    }),
  );
  for (const entry of fetched) if (entry) await cache.put(...entry);
}

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      for (const request of await cache.keys()) {
        const { pathname } = new URL(request.url);
        if (pathname.startsWith("/assets/") && !ASSETS.includes(pathname)) await cache.delete(request);
      }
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
