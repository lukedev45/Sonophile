import "server-only";

/** Maximum accepted JSON request body size for custom API endpoints (256 KiB). */
export const MAX_JSON_BODY_BYTES = 256 * 1024;

/** Maximum accepted request body size for `/api/auth/[...all]` endpoints (64 KiB). */
export const MAX_AUTH_BODY_BYTES = 64 * 1024;

/** Standard response headers forbidding proxy and browser caching of personal data. */
export const NO_STORE_HEADERS: Readonly<Record<string, string>> = {
  "Cache-Control": "no-store",
};

/** Returns a structured JSON API error response with Cache-Control: no-store. */
export function apiError(
  status: number,
  error: string,
  message: string,
): Response {
  return Response.json(
    { error, message },
    { status, headers: NO_STORE_HEADERS },
  );
}

/**
 * Validates the request Origin against the site's canonical origin.
 * - State-changing routes (`POST`, `DELETE`) set `requireOrigin: true` and
 *   require an exact `Origin` match.
 * - Same-origin browser `GET` requests do not send an `Origin` header, so
 *   `GET` routes set `requireOrigin: false`: they reject whenever `Origin` is
 *   present and does not match, or when `Sec-Fetch-Site` is `"cross-site"`.
 */
export function checkOrigin(
  request: Request,
  expectedOrigin: string,
  { requireOrigin }: Readonly<{ requireOrigin: boolean }>,
): Response | null {
  const origin = request.headers.get("origin");
  if (origin !== null) {
    if (origin !== expectedOrigin) {
      return apiError(403, "invalid_origin", "Request origin is not allowed.");
    }
    return null;
  }

  if (requireOrigin) {
    return apiError(
      403,
      "invalid_origin",
      "Request origin header is required.",
    );
  }

  const fetchSite = request.headers.get("sec-fetch-site");
  if (fetchSite === "cross-site") {
    return apiError(
      403,
      "invalid_origin",
      "Cross-site requests are not allowed.",
    );
  }

  return null;
}

/** Requires a `Content-Type` header starting with `application/json`. */
export function checkJsonContentType(request: Request): Response | null {
  const contentType = request.headers.get("content-type") ?? "";
  const mediaType = contentType.split(";")[0]?.trim().toLowerCase() ?? "";
  if (mediaType !== "application/json") {
    return apiError(
      415,
      "unsupported_media_type",
      "Content-Type must be application/json.",
    );
  }
  return null;
}

export type RawBodyResult =
  | Readonly<{ ok: true; bytes: Uint8Array<ArrayBuffer> }>
  | Readonly<{ ok: false; response: Response }>;

export type JsonBodyResult =
  | Readonly<{ ok: true; data: unknown }>
  | Readonly<{ ok: false; response: Response }>;

/**
 * Reads a raw request body while streaming a hard byte cap so oversized
 * payloads are rejected with 413 even when `Content-Length` is omitted or
 * forged. Returns an empty `Uint8Array` when `request.body` is null.
 */
export async function readRawBodyWithLimit(
  request: Request,
  maxBytes: number = MAX_JSON_BODY_BYTES,
): Promise<RawBodyResult> {
  const declaredLength = request.headers.get("content-length");
  if (declaredLength !== null) {
    const parsedLength = Number(declaredLength);
    if (Number.isFinite(parsedLength) && parsedLength > maxBytes) {
      return {
        ok: false,
        response: apiError(
          413,
          "payload_too_large",
          `Request body exceeds ${String(maxBytes)} bytes.`,
        ),
      };
    }
  }

  if (request.body === null) {
    return { ok: true, bytes: new Uint8Array(0) };
  }

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      totalBytes += value.byteLength;
      if (totalBytes > maxBytes) {
        await reader.cancel();
        return {
          ok: false,
          response: apiError(
            413,
            "payload_too_large",
            `Request body exceeds ${String(maxBytes)} bytes.`,
          ),
        };
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const merged = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }

  return { ok: true, bytes: merged };
}

/**
 * Reads and parses a JSON request body while streaming a hard byte cap so
 * oversized payloads are rejected with 413 even when `Content-Length` is
 * omitted or forged.
 */
export async function readJsonBodyWithLimit(
  request: Request,
  maxBytes: number = MAX_JSON_BODY_BYTES,
): Promise<JsonBodyResult> {
  if (request.body === null) {
    const declaredLength = request.headers.get("content-length");
    if (declaredLength !== null) {
      const parsedLength = Number(declaredLength);
      if (Number.isFinite(parsedLength) && parsedLength > maxBytes) {
        return {
          ok: false,
          response: apiError(
            413,
            "payload_too_large",
            `Request body exceeds ${String(maxBytes)} bytes.`,
          ),
        };
      }
    }
    return {
      ok: false,
      response: apiError(400, "invalid_request", "Request body is required."),
    };
  }

  const raw = await readRawBodyWithLimit(request, maxBytes);
  if (!raw.ok) return raw;

  const text = new TextDecoder("utf-8", { fatal: false }).decode(raw.bytes);
  try {
    return { ok: true, data: JSON.parse(text) as unknown };
  } catch {
    return {
      ok: false,
      response: apiError(
        400,
        "invalid_request",
        "Request body must be valid JSON.",
      ),
    };
  }
}

/**
 * Extracts the client IP from Cloudflare's `CF-Connecting-IP` header (trusted
 * because `sonophile-web` allows TCP 443 solely from Cloudflare), falling back
 * to the first `X-Forwarded-For` entry for local/test requests.
 */
export function getClientIp(headers: Headers): string {
  const cfIp = headers.get("cf-connecting-ip")?.trim();
  if (cfIp) return cfIp;

  const forwarded = headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }

  return "unknown";
}
