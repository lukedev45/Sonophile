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
});
