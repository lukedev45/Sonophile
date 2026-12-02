import { describe, expect, it } from "vitest";
import {
  clampAnsweredAt,
  MAX_ANSWERED_AT_AGE_MS,
  MAX_ANSWERED_AT_FUTURE_MS,
} from "./attempts";

describe("clampAnsweredAt", () => {
  const receivedAt = new Date("2026-12-02T12:00:00.000Z");

  it("keeps timestamps within [receivedAt - 1 year, receivedAt + 5 minutes]", () => {
    const inside = "2026-11-30T10:00:00.000Z";
    expect(clampAnsweredAt(inside, receivedAt).toISOString()).toBe(inside);

    const exactOldBound = new Date(
      receivedAt.getTime() - MAX_ANSWERED_AT_AGE_MS,
    ).toISOString();
    expect(clampAnsweredAt(exactOldBound, receivedAt).toISOString()).toBe(
      exactOldBound,
    );

    const exactFutureBound = new Date(
      receivedAt.getTime() + MAX_ANSWERED_AT_FUTURE_MS,
    ).toISOString();
    expect(clampAnsweredAt(exactFutureBound, receivedAt).toISOString()).toBe(
      exactFutureBound,
    );
  });

  it("replaces timestamps older than 1 year or more than 5 minutes ahead with receivedAt", () => {
    const tooOld = new Date(
      receivedAt.getTime() - MAX_ANSWERED_AT_AGE_MS - 1,
    ).toISOString();
    expect(clampAnsweredAt(tooOld, receivedAt).toISOString()).toBe(
      receivedAt.toISOString(),
    );

    const tooFuture = new Date(
      receivedAt.getTime() + MAX_ANSWERED_AT_FUTURE_MS + 1,
    ).toISOString();
    expect(clampAnsweredAt(tooFuture, receivedAt).toISOString()).toBe(
      receivedAt.toISOString(),
    );
  });
});
