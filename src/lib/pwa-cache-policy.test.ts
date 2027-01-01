import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { classifyCacheStrategy, PWA_CACHE_NAME } from "./pwa-cache-policy";

const ORIGIN = "https://sonophile.co.uk";

function strategyFor(pathOrUrl: string, method = "GET") {
  return classifyCacheStrategy(new URL(pathOrUrl, ORIGIN), method, ORIGIN);
}

describe("classifyCacheStrategy", () => {
  it("ignores non-GET and cross-origin requests", () => {
    expect(strategyFor("/samples/piano/v1/C4.mp3", "POST")).toBe("ignore");
    expect(strategyFor("/practice", "HEAD")).toBe("ignore");
    expect(strategyFor("https://accounts.google.com/o/oauth2/v2/auth")).toBe(
      "ignore",
    );
    expect(strategyFor("https://de.sentry.io/api/1/envelope/")).toBe("ignore");
  });

  it("never caches API, auth, account, lab or the service worker script", () => {
    for (const path of [
      "/sw.js",
      "/api",
      "/api/health",
      "/api/attempts",
      "/api/auth/get-session",
      "/api/me/summary",
      "/account",
      "/account/settings",
      "/sign-in",
      "/sign-in/callback",
      "/lab",
      "/lab/test",
      "/unknown-route",
    ]) {
      expect(strategyFor(path), path).toBe("ignore");
    }
  });

  it("caches immutable samples, static assets, icons and manifest cache-first", () => {
    for (const path of [
      "/samples/piano/v1/C4.mp3",
      "/_next/static/chunks/main.js",
      "/pwa-icon/192",
      "/pwa-icon/512",
      "/pwa-icon/512-maskable",
      "/icon.svg",
      "/apple-icon",
      "/manifest.webmanifest",
    ]) {
      expect(strategyFor(path), path).toBe("cache-first");
    }
  });

  it("serves public app shell pages network-first", () => {
    for (const path of [
      "/",
      "/practice",
      "/practice/melody-major-1",
      "/practice/review/melody-major",
      "/stats",
      "/privacy",
    ]) {
      expect(strategyFor(path), path).toBe("network-first");
    }
  });
});

describe("public/sw.js parity", () => {
  it("uses PWA_CACHE_NAME, ignores sensitive routes, and handles samples cache-first", () => {
    const source = readFileSync("public/sw.js", "utf8");
    expect(source).toContain(`const CACHE_NAME = "${PWA_CACHE_NAME}"`);
    expect(source).toContain('request.method !== "GET"');
    expect(source).toContain("url.origin !== self.location.origin");
    for (const guarded of [
      '"/api"',
      '"/account"',
      '"/sign-in"',
      '"/lab"',
      '"/sw.js"',
    ]) {
      expect(source).toContain(guarded);
    }
    expect(source).toContain('"/samples/"');
    expect(source).toContain("self.skipWaiting()");
    expect(source).toContain("self.clients.claim()");
  });
});
