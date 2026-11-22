/**
 * Builds the error every parser in src/theory throws, so messages share one
 * shape: what was being parsed, the exact input (quoted, so stray spaces show)
 * and what was wrong with it.
 */
export function parseError(
  kind: string,
  input: string,
  reason: string,
): SyntaxError {
  return new SyntaxError(`Invalid ${kind} ${JSON.stringify(input)}: ${reason}`);
}
