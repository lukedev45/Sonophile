import { z } from "zod";

export const THEME_STORAGE_KEY = "sonophile.theme";

export const THEME_PREFERENCES = ["system", "light", "dark"] as const;

export type ThemePreference = (typeof THEME_PREFERENCES)[number];

export const themePreferenceSchema = z.enum(THEME_PREFERENCES);

export type ThemeStorage = Readonly<{
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
  removeItem: (key: string) => void;
}>;

/**
 * Parses a raw stored theme string through Zod, falling back to `"system"` on
 * null, empty, or unexpected values.
 */
export function parseThemePreference(raw: unknown): ThemePreference {
  const parsed = themePreferenceSchema.safeParse(raw);
  return parsed.success ? parsed.data : "system";
}

/** Reads the user's saved theme preference safely (never throws if storage is blocked). */
export function readThemePreference(
  storage: Pick<ThemeStorage, "getItem"> | null | undefined,
): ThemePreference {
  if (storage == null) return "system";
  try {
    return parseThemePreference(storage.getItem(THEME_STORAGE_KEY));
  } catch {
    return "system";
  }
}

/** Persists `"light"` / `"dark"` in storage, or removes the key for `"system"`. */
export function writeThemePreference(
  storage: Pick<ThemeStorage, "setItem" | "removeItem"> | null | undefined,
  preference: ThemePreference,
): void {
  if (storage == null) return;
  try {
    if (preference === "system") {
      storage.removeItem(THEME_STORAGE_KEY);
    } else {
      storage.setItem(THEME_STORAGE_KEY, preference);
    }
  } catch {
    // Ignore storage quota or private-mode security errors; the in-memory DOM
    // attribute still reflects the user's selection for this tab.
  }
}

/**
 * Applies the preference to the document root's `data-theme` attribute.
 * Removing `data-theme` lets CSS `@media (prefers-color-scheme: dark)` drive
 * `"system"` mode without JavaScript.
 */
export function applyThemePreference(
  root: Pick<HTMLElement, "dataset"> | null | undefined,
  preference: ThemePreference,
): void {
  if (root == null) return;
  if (preference === "system") {
    delete root.dataset.theme;
  } else {
    root.dataset.theme = preference;
  }
}

/**
 * Synchronous inline script placed in `<head>` so saved `"light"` / `"dark"`
 * preferences apply before first paint (zero flash of wrong theme) without
 * making static routes dynamic. Permitted by static CSP (`script-src 'self' 'unsafe-inline'`).
 */
export const THEME_INIT_SCRIPT = `(function(){try{var t=window.localStorage.getItem(${JSON.stringify(THEME_STORAGE_KEY)});if(t==="light"||t==="dark"){document.documentElement.dataset.theme=t;}}catch(e){}})();`;
