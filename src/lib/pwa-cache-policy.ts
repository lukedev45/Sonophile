export const PWA_CACHE_NAME = "sonophile-v1";

export type CacheStrategy = "ignore" | "cache-first" | "network-first";

const IGNORED_PREFIXES = ["/api", "/account", "/sign-in", "/lab"] as const;
const CACHE_FIRST_PREFIXES = [
  "/samples/",
  "/_next/static/",
  "/pwa-icon/",
] as const;
const CACHE_FIRST_EXACT = new Set([
  "/icon.svg",
  "/apple-icon",
  "/manifest.webmanifest",
]);
const NETWORK_FIRST_EXACT = new Set(["/", "/practice", "/stats", "/privacy"]);

function matchesPrefix(pathname: string, prefix: string): boolean {
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
}

/**
 * Classifies how Sonophile's service worker handles a fetch request.
 * Never caches non-GET requests, cross-origin URLs, auth/account/API routes,
 * the dev lab, or the service worker script itself.
 */
export function classifyCacheStrategy(
  url: URL,
  method: string,
  siteOrigin: string,
): CacheStrategy {
  if (method.toUpperCase() !== "GET" || url.origin !== siteOrigin) {
    return "ignore";
  }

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
