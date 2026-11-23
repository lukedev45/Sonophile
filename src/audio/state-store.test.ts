import { describe, expect, it } from "vitest";
import { createStateStore } from "./state-store";

describe("createStateStore", () => {
  it("notifies listeners on a change, but not when the value is the same", () => {
    const store = createStateStore("idle");
    const seen: string[] = [];
    store.subscribe(() => seen.push(store.get()));
    store.set("loading");
    store.set("loading");
    store.set("ready");
    expect(seen).toEqual(["loading", "ready"]);
  });

  it("stops notifying after unsubscribe", () => {
    const store = createStateStore(0);
    let calls = 0;
    const unsubscribe = store.subscribe(() => {
      calls += 1;
    });
    store.set(1);
    unsubscribe();
    store.set(2);
    expect(calls).toBe(1);
    expect(store.get()).toBe(2);
  });
});
