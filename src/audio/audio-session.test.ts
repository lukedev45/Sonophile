import { describe, expect, it } from "vitest";
import { preferPlaybackAudioSession } from "./audio-session";

describe("preferPlaybackAudioSession", () => {
  it("sets the session type to playback where the API exists", () => {
    const navigator = { audioSession: { type: "auto" } };
    expect(preferPlaybackAudioSession(navigator)).toBe(true);
    expect(navigator.audioSession.type).toBe("playback");
  });

  it("does nothing where the API is missing or not an object", () => {
    expect(preferPlaybackAudioSession({})).toBe(false);
    expect(preferPlaybackAudioSession({ audioSession: null })).toBe(false);
    expect(preferPlaybackAudioSession({ audioSession: "auto" })).toBe(false);
    expect(preferPlaybackAudioSession({ audioSession: {} })).toBe(false);
  });
});
