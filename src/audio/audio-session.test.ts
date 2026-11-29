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

  it("returns false instead of throwing if setting the session type fails", () => {
    const navigator = {
      audioSession: {
        get type() {
          return "auto";
        },
        set type(_value: string) {
          throw new Error("not allowed");
        },
      },
    };
    expect(preferPlaybackAudioSession(navigator)).toBe(false);
  });
});
