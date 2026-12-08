import { describe, expect, it } from "vitest";
import {
  applyThemePreference,
  parseThemePreference,
  readThemePreference,
  THEME_INIT_SCRIPT,
  THEME_PREFERENCES,
  THEME_STORAGE_KEY,
  type ThemeStorage,
  writeThemePreference,
} from "./theme";

function memoryStorage(initial: Record<string, string> = {}): ThemeStorage & {
  dump: () => Record<string, string>;
} {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
    removeItem: (key) => {
      map.delete(key);
    },
    dump: () => Object.fromEntries(map.entries()),
  };
}

const throwingStorage: ThemeStorage = {
  getItem: () => {
    throw new Error("storage disabled");
  },
  setItem: () => {
    throw new Error("storage disabled");
  },
  removeItem: () => {
    throw new Error("storage disabled");
  },
};

describe("parseThemePreference", () => {
  it("accepts every valid theme preference", () => {
    for (const preference of THEME_PREFERENCES) {
      expect(parseThemePreference(preference)).toBe(preference);
    }
  });

  it("falls back to system for null, empty, or unexpected values", () => {
    expect(parseThemePreference(null)).toBe("system");
    expect(parseThemePreference(undefined)).toBe("system");
    expect(parseThemePreference("")).toBe("system");
    expect(parseThemePreference("sepia")).toBe("system");
    expect(parseThemePreference(42)).toBe("system");
    expect(parseThemePreference({})).toBe("system");
  });
});

describe("readThemePreference & writeThemePreference", () => {
  it("reads saved light/dark values and defaults to system otherwise", () => {
    expect(readThemePreference(memoryStorage())).toBe("system");
    expect(
      readThemePreference(memoryStorage({ [THEME_STORAGE_KEY]: "dark" })),
    ).toBe("dark");
    expect(
      readThemePreference(memoryStorage({ [THEME_STORAGE_KEY]: "light" })),
    ).toBe("light");
    expect(
      readThemePreference(memoryStorage({ [THEME_STORAGE_KEY]: "invalid" })),
    ).toBe("system");
  });

  it("handles missing or throwing storage without crashing", () => {
    expect(readThemePreference(null)).toBe("system");
    expect(readThemePreference(undefined)).toBe("system");
    expect(readThemePreference(throwingStorage)).toBe("system");
    expect(() => writeThemePreference(null, "dark")).not.toThrow();
    expect(() => writeThemePreference(throwingStorage, "dark")).not.toThrow();
    expect(() => writeThemePreference(throwingStorage, "system")).not.toThrow();
  });

  it("stores light/dark explicitly and removes the key for system", () => {
    const store = memoryStorage();
    writeThemePreference(store, "dark");
    expect(store.dump()).toEqual({ [THEME_STORAGE_KEY]: "dark" });

    writeThemePreference(store, "light");
    expect(store.dump()).toEqual({ [THEME_STORAGE_KEY]: "light" });

    writeThemePreference(store, "system");
    expect(store.dump()).toEqual({});
  });
});

describe("applyThemePreference", () => {
  it("sets data-theme for explicit modes and removes it for system", () => {
    const root: { dataset: DOMStringMap } = {
      dataset: {} as DOMStringMap,
    };
    applyThemePreference(root, "dark");
    expect(root.dataset.theme).toBe("dark");

    applyThemePreference(root, "light");
    expect(root.dataset.theme).toBe("light");

    applyThemePreference(root, "system");
    expect("theme" in root.dataset).toBe(false);
  });

  it("ignores a null or undefined root", () => {
    expect(() => applyThemePreference(null, "dark")).not.toThrow();
    expect(() => applyThemePreference(undefined, "light")).not.toThrow();
  });
});

describe("THEME_INIT_SCRIPT", () => {
  function runInitScript(storage: ThemeStorage): Record<string, string> {
    const dataset: Record<string, string> = {};
    const fakeWindow = { localStorage: storage };
    const fakeDocument = { documentElement: { dataset } };
    const run = new Function("window", "document", THEME_INIT_SCRIPT) as (
      w: typeof fakeWindow,
      d: typeof fakeDocument,
    ) => void;
    run(fakeWindow, fakeDocument);
    return dataset;
  }

  it("applies saved light/dark before first paint and leaves system or invalid unset", () => {
    expect(
      runInitScript(memoryStorage({ [THEME_STORAGE_KEY]: "dark" })),
    ).toEqual({ theme: "dark" });
    expect(
      runInitScript(memoryStorage({ [THEME_STORAGE_KEY]: "light" })),
    ).toEqual({ theme: "light" });
    expect(runInitScript(memoryStorage())).toEqual({});
    expect(
      runInitScript(memoryStorage({ [THEME_STORAGE_KEY]: "system" })),
    ).toEqual({});
    expect(
      runInitScript(memoryStorage({ [THEME_STORAGE_KEY]: "garbage" })),
    ).toEqual({});
    expect(runInitScript(throwingStorage)).toEqual({});
  });
});
