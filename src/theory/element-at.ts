/**
 * The item at `index`, throwing a RangeError if there is none.
 *
 * With `noUncheckedIndexedAccess`, `items[i]` is typed `T | undefined` even
 * when the caller has already kept `i` in range. This turns that impossible
 * `undefined` into a loud error in one tested place, instead of a branch
 * repeated (and never taken) at every lookup.
 */
export function elementAt<T>(items: readonly T[], index: number): T {
  const item = items[index];
  if (item === undefined) {
    throw new RangeError(
      `No item at index ${index} of a list of ${items.length}`,
    );
  }
  return item;
}
