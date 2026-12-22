import { expect, test } from "@playwright/test";
import { PWA_CACHE_NAME } from "@/lib/pwa-cache-policy";

test("serves web manifest, static PNG icons and non-cached sw.js", async ({
  request,
}) => {
  const manifestRes = await request.get("/manifest.webmanifest");
  expect(manifestRes.status()).toBe(200);
  const manifest = (await manifestRes.json()) as {
    name?: string;
    short_name?: string;
    start_url?: string;
    display?: string;
    icons?: Array<{ src: string; sizes?: string; purpose?: string }>;
  };
  expect(manifest.name).toBe("Sonophile");
  expect(manifest.short_name).toBe("Sonophile");
  expect(manifest.start_url).toBe("/");
  expect(manifest.display).toBe("standalone");
  expect(manifest.icons?.some((icon) => icon.sizes === "192x192")).toBe(true);
  expect(
    manifest.icons?.some(
      (icon) => icon.sizes === "512x512" && icon.purpose === "maskable",
    ),
  ).toBe(true);

  for (const iconPath of [
    "/pwa-icon/192",
    "/pwa-icon/512",
    "/pwa-icon/512-maskable",
    "/apple-icon",
  ]) {
    const iconRes = await request.get(iconPath);
    expect(iconRes.status(), iconPath).toBe(200);
    expect(iconRes.headers()["content-type"], iconPath).toContain("image/png");
  }

  const swRes = await request.get("/sw.js");
  expect(swRes.status()).toBe(200);
  expect(swRes.headers()["content-type"]).toContain("javascript");
  expect(swRes.headers()["cache-control"]).toContain("no-store");
  expect(swRes.headers()["cache-control"]).toContain("no-cache");
});

test("registers sw.js without CSP errors, caches piano samples and never caches /api/*", async ({
  page,
}) => {
  const cspViolations: string[] = [];
  page.on("console", (message) => {
    const text = message.text();
    if (text.includes("Content Security Policy")) {
      cspViolations.push(text);
    }
  });

  await page.goto("/");

  const scriptUrl = await page.evaluate(async () => {
    const registration = await navigator.serviceWorker.ready;
    if (navigator.serviceWorker.controller === null) {
      await new Promise<void>((resolve) => {
        navigator.serviceWorker.addEventListener(
          "controllerchange",
          () => resolve(),
          { once: true },
        );
      });
    }
    return registration.active?.scriptURL ?? "";
  });
  expect(scriptUrl.endsWith("/sw.js")).toBe(true);

  await page.goto("/practice");

  const cachedUrls = await page.evaluate(async (cacheName) => {
    await fetch("/samples/piano/v1/C4.mp3");
    await fetch("/api/health");
    const cache = await caches.open(cacheName);
    const keys = await cache.keys();
    return keys.map((req) => new URL(req.url).pathname);
  }, PWA_CACHE_NAME);

  expect(cachedUrls).toContain("/samples/piano/v1/C4.mp3");
  expect(cachedUrls).not.toContain("/api/health");
  expect(cspViolations).toEqual([]);
});
