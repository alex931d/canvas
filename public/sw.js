/*
 * Offline support (registered by src/components/offline/service-worker.tsx).
 *
 * Keeps on this device:
 *  - the app's own files (/_next/static, fonts, icons, the Lua engine),
 *    which never change under one name, from here first;
 *  - the pages of boards opened here (and the board lists), from the
 *    network first: the saved copy when there's no connection, or when the
 *    network takes more than a few seconds (lecture-hall Wi-Fi);
 *  - the pictures on those boards.
 * Changes made offline are already kept in the browser and sent when the
 * connection is back (src/lib/local-store/store.ts); this makes the boards
 * open at all. Anything else that can't load offline gets /offline, which
 * lists what can. Signing out deletes the saved pages and pictures.
 */

const STATIC = "canvas-static-v1";
const PAGES = "canvas-pages-v1";
const PICTURES = "canvas-pictures-v1";
const KEEP = [STATIC, PAGES, PICTURES];
const OFFLINE = "/offline";
/** How long a page may take before the saved copy is shown instead. */
const SLOW_MS = 4000;
const LIMITS = { [STATIC]: 800, [PAGES]: 80, [PICTURES]: 400 };

/** Pages worth keeping for offline: the board lists and the boards. */
const keepsPage = (path) =>
  path === "/" ||
  path === "/local" ||
  path.startsWith("/local/") ||
  path.startsWith("/drawings/");
const isStatic = (path) =>
  path.startsWith("/_next/static/") ||
  /^\/(icons|covers|pixel|lua)\//.test(path) ||
  path === "/icon.svg" ||
  path === "/manifest.webmanifest";
const isPicture = (path) => /^\/api\/assets\/[^/]+$/.test(path);

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      // The offline page, and the files it needs to show.
      const cache = await caches.open(STATIC);
      const res = await fetch(OFFLINE, { cache: "reload" });
      if (res.ok) {
        const html = await res.clone().text();
        await cache.put(OFFLINE, res);
        const files = [
          ...new Set(html.match(/\/_next\/static\/[^"'\s)\\]+/g) ?? []),
        ];
        await Promise.all(files.map((f) => cache.add(f).catch(() => {})));
      }
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      for (const name of await caches.keys())
        if (name.startsWith("canvas-") && !KEEP.includes(name))
          await caches.delete(name);
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("message", (event) => {
  // Signing out: this device shouldn't keep the account's boards.
  if (event.data?.type === "forget-account")
    event.waitUntil(
      Promise.all([caches.delete(PAGES), caches.delete(PICTURES)]),
    );
});

/** Keep a cache from growing for ever: drop its oldest entries. */
async function trim(name) {
  const cache = await caches.open(name);
  const keys = await cache.keys();
  const over = keys.length - LIMITS[name];
  for (let i = 0; i < over; i++) await cache.delete(keys[i]);
}

async function fromCacheFirst(request, name) {
  const cached = await caches.match(request, { cacheName: name });
  if (cached) return cached;
  const res = await fetch(request);
  if (res.status === 200 && res.type === "basic") {
    try {
      const cache = await caches.open(name);
      await cache.put(request, res.clone());
      void trim(name);
    } catch {
      // Storage full: it still shows, it just isn't kept.
    }
  }
  return res;
}

/** The page's address without its query, which is how pages are kept. */
const pageKey = (url) => url.origin + url.pathname;

async function page(event, url) {
  const key = pageKey(url);
  const cache = await caches.open(PAGES);
  const network = fetch(event.request).then(async (res) => {
    // Only a page that really loaded: not a sign-in redirect or an error.
    if (
      res.ok &&
      !res.redirected &&
      res.type === "basic" &&
      (res.headers.get("content-type") ?? "").includes("text/html")
    ) {
      await cache.put(key, res.clone()).catch(() => {});
      void trim(PAGES);
    }
    return res;
  });
  const saved = await cache.match(key);
  if (!saved) {
    try {
      return await network;
    } catch {
      return (await caches.match(OFFLINE)) ?? Response.error();
    }
  }
  // Saved before: the network if it answers soon, the saved copy if not
  // (the network keeps going and updates it for next time).
  event.waitUntil(network.catch(() => {}));
  const slow = new Promise((resolve) =>
    setTimeout(() => resolve(null), SLOW_MS),
  );
  try {
    const res = await Promise.race([network, slow]);
    return res ?? saved;
  } catch {
    return saved;
  }
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  // Videos ask for parts of themselves (Range), which can't be kept whole.
  if (request.method !== "GET" || request.headers.has("range")) return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (isStatic(url.pathname)) {
    event.respondWith(fromCacheFirst(request, STATIC));
    return;
  }
  if (isPicture(url.pathname)) {
    event.respondWith(fromCacheFirst(request, PICTURES));
    return;
  }
  if (request.mode === "navigate") {
    if (keepsPage(url.pathname)) {
      event.respondWith(page(event, url));
      return;
    }
    if (url.pathname === OFFLINE) return;
    // Other pages: the network, or the offline page when there's none.
    event.respondWith(
      fetch(request).catch(
        async () => (await caches.match(OFFLINE)) ?? Response.error(),
      ),
    );
  }
});
