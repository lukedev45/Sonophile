/**
 * Marks a branch the type checker has proven unreachable, typically the
 * `default` case of a switch over a union. Adding a member to the union then
 * breaks compilation at every such switch until the new case is handled. If a
 * value still gets here at runtime (for example from unvalidated input), it
 * throws instead of carrying on silently.
 */
export function assertNever(value: never): never {
  throw new Error(`Unhandled value: ${describeValue(value)}`);
}

// JSON.stringify is the most readable for objects, but it throws on BigInt and
// circular structures and returns undefined for undefined, functions and
// symbols. Fall back to String() so describing the value never hides the
// original problem.
function describeValue(value: unknown): string {
  try {
    return JSON.stringify(value) ?? String(value);
  } catch {
    return String(value);
  }
}
