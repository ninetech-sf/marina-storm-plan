// Opens owner and crew pages without signal. It never touches the backend: the pages keep their own changes.
const CACHE = "holdfast-1";
const PATIENCE_MS = 4000;

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    for (const name of await caches.keys()) if (name !== CACHE) await caches.delete(name);
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== location.origin) return;
  if (url.pathname.startsWith("/_next/static/")) event.respondWith(file(request));
  else if (request.mode === "navigate" && /^\/[a-z]{2}\/(p|crew)\/[^/]+$/.test(url.pathname)) event.respondWith(page(request, url.pathname));
});

// Built files never change under the same name.
async function file(request) {
  const cache = await caches.open(CACHE);
  const known = await cache.match(request, { ignoreVary: true });
  if (known) return known;
  const fresh = await fetch(request);
  if (fresh.ok) await cache.put(request, fresh.clone());
  return fresh;
}

// The live page when it arrives in time, the saved one when the signal is weak or gone.
async function page(request, path) {
  const cache = await caches.open(CACHE);
  const known = await cache.match(path, { ignoreVary: true });
  const live = fetch(request).then(async (fresh) => {
    if (fresh.ok && !fresh.redirected) await cache.put(path, fresh.clone());
    return fresh.status >= 500 && known ? known : fresh;
  });
  if (!known) return live;
  const late = new Promise((resolve) => setTimeout(resolve, PATIENCE_MS, known));
  return Promise.race([live.catch(() => known), late]);
}
