// Sonophile service worker: caches immutable piano samples and static assets
// on demand (preserving lazy audio loading) and serves public app pages
// network-first for offline practice. Never caches APIs, auth, account, /lab,
// cross-origin requests or this script itself.
// Keep rules in sync with src/lib/pwa-cache-policy.ts.

const CACHE_NAME = "sonophile-v1";
const CACHE_PREFIX = "sonophile-";
const IGNORED_PREFIXES = ["/api", "/account", "/sign-in", "/lab"];
const CACHE_FIRST_PREFIXES = ["/samples/", "/_next/static/", "/pwa-icon/"];
const CACHE_FIRST_EXACT = new Set([
  "/icon.svg",
  "/apple-icon",
  "/manifest.webmanifest",
]);
const NETWORK_FIRST_EXACT = new Set(["/", "/practice", "/stats", "/privacy"]);

function matchesPrefix(pathname, prefix) {
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
}

function classify(url) {
  const { pathname } = url;
  if (pathname === "/sw.js") return "ignore";
  if (IGNORED_PREFIXES.some((prefix) => matchesPrefix(pathname, prefix))) {
    return "ignore";
  }
  if (
    CACHE_FIRST_EXACT.has(pathname) ||
    CACHE_FIRST_PREFIXES.some((prefix) => pathname.startsWith(prefix))
  ) {
    return "cache-first";
  }
  if (NETWORK_FIRST_EXACT.has(pathname) || pathname.startsWith("/practice/")) {
    return "network-first";
  }
  return "ignore";
}

function isCacheableResponse(response) {
  return response.ok && response.type === "basic";
}

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

async function cacheFirst(request) {
  const cache = await caches.open(CACHE_NAME);
  const cached = await cache.match(request);
  if (cached) return cached;

  const response = await fetch(request);
  if (isCacheableResponse(response)) {
    await cache.put(request, response.clone());
  }
  return response;
}

async function networkFirst(request) {
  const cache = await caches.open(CACHE_NAME);
  try {
    const response = await fetch(request);
    if (isCacheableResponse(response)) {
      await cache.put(request, response.clone());
    }
    return response;
  } catch (error) {
    const cached = await cache.match(request);
    if (cached) return cached;
    throw error;
  }
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  const strategy = classify(url);
  if (strategy === "cache-first") {
    event.respondWith(cacheFirst(request));
  } else if (strategy === "network-first") {
    event.respondWith(networkFirst(request));
  }
});
