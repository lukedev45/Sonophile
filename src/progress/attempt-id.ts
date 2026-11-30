/**
 * A new attempt id: a random version 4 UUID, made in the browser so that an
 * attempt keeps the same id when Phase 4 uploads it, and uploading twice adds
 * nothing.
 *
 * It uses crypto.getRandomValues, not crypto.randomUUID: browsers offer
 * randomUUID only on HTTPS and localhost, so it would fail when a phone opens
 * the dev server over the local network. `fill` stands in for
 * getRandomValues in tests.
 */
export function newAttemptId(
  fill: (bytes: Uint8Array) => Uint8Array = (bytes) =>
    crypto.getRandomValues(bytes),
): string {
  const bytes = fill(new Uint8Array(16)).map((byte, index) => {
    // RFC 9562: the top four bits of byte 6 are the version (4), and the top
    // two bits of byte 8 are the variant (binary 10).
    if (index === 6) return (byte & 0x0f) | 0x40;
    if (index === 8) return (byte & 0x3f) | 0x80;
    return byte;
  });
  const hex = Array.from(bytes, (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    hex.slice(12, 16),
    hex.slice(16, 20),
    hex.slice(20),
  ].join("-");
}

/**
 * A new session id: a random version 4 UUID made when a practice session
 * starts (and again on restart), shared by every attempt in that session.
 */
export const newSessionId = newAttemptId;
