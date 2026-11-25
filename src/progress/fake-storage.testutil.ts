import type { KeyValueStorage } from "./guest-store";

/** A Web Storage stand-in for tests, which can be made to fail. */
export type FakeStorage = KeyValueStorage & {
  /** What is stored, by key. */
  readonly items: Map<string, string>;
  /** The key of every write that succeeded, in order. */
  readonly writes: string[];
  /** While true, every getItem throws, as when the browser blocks storage. */
  readsFail: boolean;
  /** setItem throws a QuotaExceededError for each key this returns true for. */
  writesFail: (key: string) => boolean;
};

export function createFakeStorage(
  initial: Readonly<Record<string, string>> = {},
): FakeStorage {
  const items = new Map(Object.entries(initial));
  const writes: string[] = [];
  const storage: FakeStorage = {
    items,
    writes,
    readsFail: false,
    writesFail: () => false,
    getItem(key) {
      if (storage.readsFail) {
        throw new DOMException("The operation is insecure.", "SecurityError");
      }
      return items.get(key) ?? null;
    },
    setItem(key, value) {
      if (storage.writesFail(key)) {
        throw new DOMException(
          "The quota has been exceeded.",
          "QuotaExceededError",
        );
      }
      items.set(key, value);
      writes.push(key);
    },
  };
  return storage;
}
