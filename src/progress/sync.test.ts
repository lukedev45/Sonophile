import { describe, expect, it, vi } from "vitest";
import {
  ATTEMPT_IDS,
  exampleAttempt,
  exampleHarmonyAttempt,
} from "./example-attempt.testutil";
import { createFakeStorage } from "./fake-storage.testutil";
import { openGuestStore } from "./guest-store";
import {
  type FetchLike,
  fetchServerProgress,
  fetchServerReview,
  fetchServerSummary,
  flushPendingUploads,
  importGuestAttempts,
  SYNC_BATCH_SIZE,
  updateServerDailyGoal,
} from "./sync";
import { summarizeGuestProgress } from "./guest-summary";

const [ID_A, ID_B, ID_C, ID_D] = ATTEMPT_IDS;

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("flushPendingUploads (outbox)", () => {
  it("returns zero counts without calling fetch when the outbox is empty", async () => {
    const storage = createFakeStorage();
    const store = openGuestStore(() => storage);
    const fetchFn = vi.fn<FetchLike>();

    const result = await flushPendingUploads(store, fetchFn);
    expect(result).toEqual({
      stored: 0,
      duplicate: 0,
      rejected: 0,
      remaining: 0,
      failed: false,
    });
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it("keeps offline attempts queued until network returns, then sends them once and removes confirmed and rejected items", async () => {
    const storage = createFakeStorage();
    const store = openGuestStore(() => storage);

    store.enqueuePending(exampleAttempt(ID_A));
    store.enqueuePending(exampleHarmonyAttempt(ID_B));
    store.enqueuePending(exampleAttempt(ID_C));

    // Offline: network throws -> every attempt stays queued in local storage.
    const offlineFetch: FetchLike = vi.fn(async () => {
      throw new TypeError("Failed to fetch");
    });
    const offlineResult = await flushPendingUploads(store, offlineFetch);
    expect(offlineResult).toEqual({
      stored: 0,
      duplicate: 0,
      rejected: 0,
      remaining: 3,
      failed: true,
    });
    expect(store.pendingUploads().map((a) => a.id)).toEqual([ID_A, ID_B, ID_C]);

    // Network returns: A stored, B duplicate, C rejected -> all three leave local storage.
    const onlineFetch = vi.fn<FetchLike>(async () =>
      jsonResponse({
        results: [
          { id: ID_A, status: "stored" },
          { id: ID_B, status: "duplicate" },
          { id: ID_C, status: "rejected", reason: "key_mismatch" },
        ],
      }),
    );

    const onlineResult = await flushPendingUploads(store, onlineFetch);
    expect(onlineResult).toEqual({
      stored: 1,
      duplicate: 1,
      rejected: 1,
      remaining: 0,
      failed: false,
    });
    expect(onlineFetch).toHaveBeenCalledTimes(1);
    expect(store.pendingUploads()).toEqual([]);

    // A second flush sends nothing (rejected C is dropped, not retried forever).
    const secondFlush = await flushPendingUploads(store, onlineFetch);
    expect(secondFlush.remaining).toBe(0);
    expect(onlineFetch).toHaveBeenCalledTimes(1);
  });

  it("leaves items queued when the server returns non-200 or invalid JSON", async () => {
    const storage = createFakeStorage();
    const store = openGuestStore(() => storage);
    store.enqueuePending(exampleAttempt(ID_A));

    const serverErrorFetch: FetchLike = async () =>
      jsonResponse({ error: "internal_error", message: "boom" }, 500);
    expect(await flushPendingUploads(store, serverErrorFetch)).toEqual({
      stored: 0,
      duplicate: 0,
      rejected: 0,
      remaining: 1,
      failed: true,
    });
    expect(store.pendingUploads().map((a) => a.id)).toEqual([ID_A]);

    const badShapeFetch: FetchLike = async () => jsonResponse({ nope: true });
    expect(await flushPendingUploads(store, badShapeFetch)).toEqual({
      stored: 0,
      duplicate: 0,
      rejected: 0,
      remaining: 1,
      failed: true,
    });

    const badJsonFetch: FetchLike = async () =>
      new Response("not-json", { status: 200 });
    expect(await flushPendingUploads(store, badJsonFetch)).toEqual({
      stored: 0,
      duplicate: 0,
      rejected: 0,
      remaining: 1,
      failed: true,
    });
  });

  it("chunks more than 100 pending attempts into batches of SYNC_BATCH_SIZE", async () => {
    const storage = createFakeStorage();
    const store = openGuestStore(() => storage);

    for (let i = 0; i < SYNC_BATCH_SIZE + 5; i += 1) {
      const id = `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`;
      store.enqueuePending(exampleAttempt(id));
    }

    const batchSizes: number[] = [];
    const fetchFn: FetchLike = async (_url, init) => {
      const parsed = JSON.parse(String(init?.body)) as {
        source: string;
        attempts: { id: string }[];
      };
      expect(parsed.source).toBe("live");
      batchSizes.push(parsed.attempts.length);
      return jsonResponse({
        results: parsed.attempts.map((a) => ({ id: a.id, status: "stored" })),
      });
    };

    const result = await flushPendingUploads(store, fetchFn);
    expect(batchSizes).toEqual([100, 5]);
    expect(result.stored).toBe(105);
    expect(result.remaining).toBe(0);
    expect(store.pendingUploads()).toEqual([]);
  });
});

describe("importGuestAttempts", () => {
  it("uploads only non-declined guest attempts with source='import' and removes confirmed ones", async () => {
    const storage = createFakeStorage();
    const store = openGuestStore(() => storage);

    store.save(exampleAttempt(ID_A));
    store.save(exampleHarmonyAttempt(ID_B));
    store.declineGuestImport([ID_A]);
    store.save(exampleAttempt(ID_C));

    const sentIds: string[] = [];
    const fetchFn: FetchLike = async (_url, init) => {
      const parsed = JSON.parse(String(init?.body)) as {
        source: string;
        attempts: { id: string }[];
      };
      expect(parsed.source).toBe("import");
      sentIds.push(...parsed.attempts.map((a) => a.id));
      return jsonResponse({
        results: [
          { id: ID_B, status: "stored" },
          { id: ID_C, status: "rejected", reason: "unknown_level" },
        ],
      });
    };

    const result = await importGuestAttempts(store, fetchFn);
    expect(sentIds).toEqual([ID_B, ID_C]);
    expect(result).toEqual({
      stored: 1,
      duplicate: 0,
      rejected: 1,
      remaining: 0,
      failed: false,
    });
    // Declined A stays locally; uploaded B and rejected C leave local storage.
    expect(store.attempts().map((a) => a.id)).toEqual([ID_A]);
    expect(store.importableAttempts()).toEqual([]);
  });

  it("keeps remaining guest attempts locally if import fails mid-way", async () => {
    const storage = createFakeStorage();
    const store = openGuestStore(() => storage);
    store.save(exampleAttempt(ID_D));

    const result = await importGuestAttempts(store, async () => {
      throw new Error("offline");
    });
    expect(result.failed).toBe(true);
    expect(result.remaining).toBe(1);
    expect(store.importableAttempts().map((a) => a.id)).toEqual([ID_D]);
  });
});

describe("fetchServerProgress", () => {
  it("parses valid GET /api/progress responses and handles failures cleanly", async () => {
    const ok = await fetchServerProgress(async () =>
      jsonResponse({
        levels: {
          "melody-major-1": {
            questionsAnswered: 10,
            sessionsFinished: 1,
            bestSessionScore: 90,
            lastPractisedAt: "2026-12-01T10:00:00.000Z",
          },
        },
      }),
    );
    expect(ok.ok).toBe(true);
    if (ok.ok) {
      expect(ok.levels["melody-major-1"]?.bestSessionScore).toBe(90);
    }

    expect(
      await fetchServerProgress(async () => jsonResponse({}, 401)),
    ).toEqual({ ok: false });
    expect(
      await fetchServerProgress(
        async () => new Response("bad", { status: 200 }),
      ),
    ).toEqual({ ok: false });
    expect(
      await fetchServerProgress(async () => jsonResponse({ bad: true })),
    ).toEqual({ ok: false });
    expect(
      await fetchServerProgress(async () => {
        throw new Error("network");
      }),
    ).toEqual({ ok: false });
  });
});

describe("fetchServerSummary", () => {
  it("fetches and validates GET /api/me/summary with optional query params and handles failures cleanly", async () => {
    const emptyStore = openGuestStore(() => createFakeStorage());
    const summary = summarizeGuestProgress(emptyStore, {
      now: new Date("2026-12-03T12:00:00.000Z"),
      timeZone: "UTC",
    });

    const requestedUrls: string[] = [];
    const okPlain = await fetchServerSummary(async (url) => {
      requestedUrls.push(url);
      return jsonResponse({ summary });
    });
    expect(okPlain).toEqual({ ok: true, summary });

    const sessionOutcome = {
      sessionId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
      sessionKind: "level" as const,
      finished: true,
      itemXp: 8,
      sessionXp: 5,
      firstPassXp: 10,
      totalXp: 23,
      newlyPassed: true,
      countedStreakDay: true,
      currentStreak: 1,
      dailyGoal: { target: 1 as const, sessionsToday: 1, met: true },
    };
    const okWithParams = await fetchServerSummary(
      async (url) => {
        requestedUrls.push(url);
        return jsonResponse({ summary, sessionOutcome });
      },
      {
        timeZone: "Europe/London",
        sessionId: sessionOutcome.sessionId,
      },
    );
    expect(okWithParams).toEqual({ ok: true, summary, sessionOutcome });
    expect(requestedUrls).toEqual([
      "/api/me/summary",
      `/api/me/summary?timeZone=Europe%2FLondon&sessionId=${sessionOutcome.sessionId}`,
    ]);

    expect(await fetchServerSummary(async () => jsonResponse({}, 401))).toEqual(
      { ok: false },
    );
    expect(
      await fetchServerSummary(
        async () => new Response("bad", { status: 200 }),
      ),
    ).toEqual({ ok: false });
    expect(
      await fetchServerSummary(async () => jsonResponse({ bad: true })),
    ).toEqual({ ok: false });
    expect(
      await fetchServerSummary(async () => {
        throw new Error("network");
      }),
    ).toEqual({ ok: false });
  });
});

describe("updateServerDailyGoal", () => {
  it("sends PUT /api/me/goal and validates the updated summary or handles errors cleanly", async () => {
    const emptyStore = openGuestStore(() => createFakeStorage());
    emptyStore.setDailyGoal(3);
    const summary = summarizeGuestProgress(emptyStore, {
      now: new Date("2026-12-03T12:00:00.000Z"),
      timeZone: "UTC",
    });

    const bodies: unknown[] = [];
    const okWithTz = await updateServerDailyGoal(
      async (_url, init) => {
        bodies.push(JSON.parse(String(init?.body)));
        return jsonResponse({ summary });
      },
      3,
      "Europe/London",
    );
    expect(okWithTz).toEqual({ ok: true, summary });

    const okNoTz = await updateServerDailyGoal(async (_url, init) => {
      bodies.push(JSON.parse(String(init?.body)));
      return jsonResponse({ summary });
    }, 2);
    expect(okNoTz).toEqual({ ok: true, summary });
    expect(bodies).toEqual([
      { dailyGoal: 3, timeZone: "Europe/London" },
      { dailyGoal: 2 },
    ]);

    expect(
      await updateServerDailyGoal(async () => jsonResponse({}, 500), 1),
    ).toEqual({ ok: false });
    expect(
      await updateServerDailyGoal(
        async () => new Response("bad", { status: 200 }),
        1,
      ),
    ).toEqual({ ok: false });
    expect(
      await updateServerDailyGoal(async () => jsonResponse({ bad: true }), 1),
    ).toEqual({ ok: false });
    expect(
      await updateServerDailyGoal(async () => {
        throw new Error("offline");
      }, 1),
    ).toEqual({ ok: false });
  });

  it("fetches and validates server-selected review questions from GET /api/me/review", async () => {
    const urls: string[] = [];
    const payload = {
      skillId: "melody-major" as const,
      reviewAvailable: true,
      itemsAnswered: 60,
      itemsRequired: 50,
      seed: 2026,
      questions: [{ levelId: "melody-major-1", seed: 42, target: "3" }],
    };

    const withAllParams = await fetchServerReview(
      async (url) => {
        urls.push(url);
        return jsonResponse(payload);
      },
      { skillId: "melody-major", seed: 2026, timeZone: "Europe/London" },
    );
    expect(withAllParams).toEqual({ ok: true, review: payload });
    expect(urls[0]).toBe(
      "/api/me/review?skillId=melody-major&seed=2026&timeZone=Europe%2FLondon",
    );

    const minimal = await fetchServerReview(
      async (url) => {
        urls.push(url);
        return jsonResponse({
          ...payload,
          reviewAvailable: false,
          questions: [],
        });
      },
      { skillId: "melody-major" },
    );
    expect(minimal.ok).toBe(true);
    expect(urls[1]).toBe("/api/me/review?skillId=melody-major");

    expect(
      await fetchServerReview(async () => jsonResponse({}, 401), {
        skillId: "melody-major",
      }),
    ).toEqual({ ok: false });
    expect(
      await fetchServerReview(
        async () => new Response("bad", { status: 200 }),
        {
          skillId: "melody-major",
        },
      ),
    ).toEqual({ ok: false });
    expect(
      await fetchServerReview(async () => jsonResponse({ bad: true }), {
        skillId: "melody-major",
      }),
    ).toEqual({ ok: false });
    expect(
      await fetchServerReview(
        async () => {
          throw new Error("offline");
        },
        { skillId: "melody-major" },
      ),
    ).toEqual({ ok: false });
  });
});
