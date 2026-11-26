import { describe, expect, it } from "vitest";
import { createFakePlayer } from "@/audio";
import { type Page, stopWhenPageIsLeft } from "./stop-on-leave";

// A window and a document whose visibility the test sets.
function fakePage() {
  let visibility = "visible";
  const events = new EventTarget();
  const page: Page = {
    window: new EventTarget(),
    document: {
      get visibilityState() {
        return visibility;
      },
      addEventListener: events.addEventListener.bind(events),
      removeEventListener: events.removeEventListener.bind(events),
      dispatchEvent: events.dispatchEvent.bind(events),
    },
  };
  return {
    page,
    setVisibility: (state: string) => {
      visibility = state;
    },
  };
}

describe("stopWhenPageIsLeft", () => {
  it("stops the player mid-phrase when the page is left", async () => {
    const { page } = fakePage();
    const player = createFakePlayer();
    stopWhenPageIsLeft(player, page);
    const playing = player.play([], 90);

    page.window.dispatchEvent(new Event("pagehide"));
    await playing;
    expect(player.stops).toBe(1);
    expect(player.getState()).toBe("ready");
  });

  // Switching tabs or apps, or locking the phone, hides the page.
  it("stops the player when the page is hidden, not when it is shown", () => {
    const { page, setVisibility } = fakePage();
    const player = createFakePlayer();
    stopWhenPageIsLeft(player, page);

    page.document.dispatchEvent(new Event("visibilitychange"));
    expect(player.stops).toBe(0);
    setVisibility("hidden");
    page.document.dispatchEvent(new Event("visibilitychange"));
    expect(player.stops).toBe(1);
  });

  it("stops listening once removed", () => {
    const { page, setVisibility } = fakePage();
    const player = createFakePlayer();
    const remove = stopWhenPageIsLeft(player, page);
    remove();
    setVisibility("hidden");
    page.window.dispatchEvent(new Event("pagehide"));
    page.document.dispatchEvent(new Event("visibilitychange"));
    expect(player.stops).toBe(0);
  });
});
