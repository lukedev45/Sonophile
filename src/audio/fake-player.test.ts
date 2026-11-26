import { describe, expect, it } from "vitest";
import { cadenceTimeline, parseKey, scaleTimeline } from "@/theory";
import { createFakePlayer } from "./fake-player";

const key = parseKey("C major");

describe("createFakePlayer", () => {
  it("records what it was asked to play, and when it was stopped", async () => {
    const player = createFakePlayer();
    expect(player.instrument).toBe("piano");
    await player.load();
    expect(player.getState()).toBe("ready");

    const first = player.play(cadenceTimeline(key), 90);
    expect(player.getState()).toBe("playing");
    const second = player.play(scaleTimeline(key), 120);
    await first; // a new play() ends the previous one

    player.stop();
    await second;
    expect(player.getState()).toBe("ready");
    expect(player.played.map((call) => call.bpm)).toEqual([90, 120]);
    expect(player.stops).toBe(1);
  });

  it("finishes a playback on request, as if it had played to the end", async () => {
    const player = createFakePlayer();
    const playing = player.play(scaleTimeline(key), 60);
    player.finish();
    await playing;
    expect(player.getState()).toBe("ready");
  });

  it("ignores stop() and finish() when nothing is playing", () => {
    const player = createFakePlayer();
    player.stop();
    player.finish();
    expect(player.getState()).toBe("idle");
    expect(player.stops).toBe(1);
  });

  // Test builds (the Playwright smoke test) use this in place of the piano.
  it("can finish each playback by itself, soon after it starts", async () => {
    const player = createFakePlayer("piano", { finishesItself: true });
    await player.play(scaleTimeline(key), 90);
    expect(player.getState()).toBe("ready");
    expect(player.played).toHaveLength(1);
  });

  it("never lets an earlier playback's own finish end a later one", async () => {
    const player = createFakePlayer("piano", { finishesItself: true });
    const first = player.play(scaleTimeline(key), 90);
    const second = player.play(cadenceTimeline(key), 90);
    await first;
    // The first playback's timer has not run yet; the second is still going.
    expect(player.getState()).toBe("playing");
    await second;
    expect(player.getState()).toBe("ready");
  });

  it("does not finish by itself unless asked", async () => {
    const player = createFakePlayer();
    void player.play(scaleTimeline(key), 90);
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(player.getState()).toBe("playing");
  });
});
