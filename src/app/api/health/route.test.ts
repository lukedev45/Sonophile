import { afterEach, describe, expect, it, vi } from "vitest";
import { GET } from "./route";

const sha = "0123456789abcdef0123456789abcdef01234567";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("GET /api/health", () => {
  it("returns 200 with the commit from COMMIT_SHA", async () => {
    vi.stubEnv("COMMIT_SHA", sha);

    const response = GET();

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("application/json");
    expect(await response.json()).toEqual({ status: "ok", commit: sha });
  });

  it("tells every cache not to store the response", () => {
    vi.stubEnv("COMMIT_SHA", sha);

    expect(GET().headers.get("cache-control")).toBe("no-store");
  });

  it('reports the commit as "unknown" when COMMIT_SHA is not set', async () => {
    vi.stubEnv("COMMIT_SHA", undefined);

    const response = GET();

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: "ok", commit: "unknown" });
  });

  it("returns 500 and logs the reason when COMMIT_SHA is malformed", async () => {
    vi.stubEnv("COMMIT_SHA", "not-a-sha");
    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined);

    const response = GET();

    expect(response.status).toBe(500);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.json()).toEqual({ status: "error" });
    expect(consoleError).toHaveBeenCalledOnce();
  });
});
