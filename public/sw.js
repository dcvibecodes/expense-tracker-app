const CACHE_NAME = "spend-less-v14";
const STATIC_ASSETS = [
  "/manifest.json",
  "/favicon.svg",
  "/favicon-32.png",
  "/apple-touch-icon.png",
  "/icon-192.png",
  "/icon-512.png",
  "/fonts/fraunces-latin-var.woff2",
  "/fonts/outfit-latin-var.woff2"
];

// Install: cache static assets
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(STATIC_ASSETS))
  );
  // Don't skipWaiting automatically — wait for user to approve update
});

// Activate: clean old caches
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

// Listen for SKIP_WAITING message from the app
self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") {
    self.skipWaiting();
  }
});

// Fetch: network-only for API, network-first for static assets
self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);

  const hasAuth = (() => {
    try {
      return !!event.request.headers.get("Authorization");
    } catch {
      return false;
    }
  })();

  // All API traffic — including /api/session, setup/login/migrate/recovery,
  // account/password changes and /api/tokens* — is network-only. Nothing is
  // ever read from or written to the cache, so signed-out pages can never
  // serve stale authenticated data.
  if (url.pathname.startsWith("/api/")) {
    event.respondWith(
      fetch(event.request).catch(() => {
        return new Response(JSON.stringify({ error: "You're offline. Connect to the internet to make changes." }), {
          status: 503,
          headers: { "Content-Type": "application/json" }
        });
      })
    );
    return;
  }

  // Static assets: network-first. Never cache token traffic or the rendered
  // sign-in/setup/migration page (served with X-Auth-Page / no-store).
  event.respondWith(
    fetch(event.request)
      .then((response) => {
        const cacheControl = response.headers.get("Cache-Control") || "";
        const isAuthPage = !!response.headers.get("X-Auth-Page") || cacheControl.includes("no-store");
        if (response.ok && event.request.method === "GET" && !hasAuth && !isAuthPage) {
          const clone = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
        }
        return response;
      })
      .catch(() => caches.match(event.request))
  );
});
