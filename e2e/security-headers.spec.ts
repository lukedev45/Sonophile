import { expect, test } from "@playwright/test";

test("served pages send CSP, HSTS and security headers without X-Powered-By or CSP errors", async ({
  page,
}) => {
  const cspViolations: string[] = [];
  page.on("console", (message) => {
    const text = message.text();
    if (text.includes("Content Security Policy")) {
      cspViolations.push(text);
    }
  });

  const homeResponse = await page.goto("/");
  expect(homeResponse).not.toBeNull();
  const headers = homeResponse?.headers() ?? {};

  expect(headers["content-security-policy"]).toContain("default-src 'self'");
  expect(headers["content-security-policy"]).toContain(
    "frame-ancestors 'none'",
  );
  expect(headers["content-security-policy"]).toContain("object-src 'none'");
  expect(headers["strict-transport-security"]).toBe(
    "max-age=31536000; includeSubDomains",
  );
  expect(headers["x-content-type-options"]).toBe("nosniff");
  expect(headers["x-frame-options"]).toBe("DENY");
  expect(headers["x-powered-by"]).toBeUndefined();

  await page.goto("/practice/melody-major-1");
  await page.getByRole("button", { name: "Start", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Question 1 of 10" }),
  ).toBeVisible();
  expect(cspViolations).toEqual([]);
});
