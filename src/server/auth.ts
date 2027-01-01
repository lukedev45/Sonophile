import "server-only";
import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { nextCookies } from "better-auth/next-js";
import { magicLink } from "better-auth/plugins/magic-link";
import { maybePruneExpiredAuthRows } from "./cleanup";
import { getDb } from "./db";
import { sendMagicLinkEmail } from "./email";
import { type AuthEnv, getAuthEnv, isAuthConfigured } from "./env";
import {
  apiError,
  checkOrigin,
  MAX_AUTH_BODY_BYTES,
  readRawBodyWithLimit,
} from "./http";
import {
  magicLinkEmailLimiter,
  type RateLimiter,
  rateLimitResponse,
} from "./rate-limit";

const THIRTY_DAYS_SECONDS = 60 * 60 * 24 * 30;
const ONE_DAY_SECONDS = 60 * 60 * 24;
const MAGIC_LINK_EXPIRY_SECONDS = 60 * 10;

export type MagicLinkDelivery = (data: {
  email: string;
  url: string;
  token: string;
}) => Promise<void>;

export type AuthInstanceOverrides = Readonly<{
  sendMagicLink?: MagicLinkDelivery;
}>;

/**
 * Returns the Better Auth session cookie name for the configured `BETTER_AUTH_URL`.
 * Production (`https://`) prefixes `__Secure-`; local `http://localhost` does not.
 */
export function sessionCookieName(baseUrl: string): string {
  return baseUrl.startsWith("https://")
    ? "__Secure-better-auth.session_token"
    : "better-auth.session_token";
}

/**
 * Creates a configured Better Auth instance. Exported separately from the
 * process singleton so integration tests can inject an isolated magic-link
 * delivery handler or production HTTPS URL.
 */
export function createAuthInstance(
  env: AuthEnv,
  overrides: AuthInstanceOverrides = {},
) {
  const siteOrigin = new URL(env.BETTER_AUTH_URL).origin;
  const useSecureCookies = env.BETTER_AUTH_URL.startsWith("https://");

  const magicLinkSender: MagicLinkDelivery | undefined =
    overrides.sendMagicLink ??
    (env.SES_FROM_ADDRESS !== undefined
      ? async ({ email, url }) => {
          const fromAddress = env.SES_FROM_ADDRESS;
          if (fromAddress === undefined) return;
          await sendMagicLinkEmail({
            to: email,
            url,
            fromAddress,
            region: env.AWS_REGION,
          });
        }
      : undefined);

  const plugins = [
    ...(magicLinkSender !== undefined
      ? [
          magicLink({
            expiresIn: MAGIC_LINK_EXPIRY_SECONDS,
            // Hash active single-use login tokens in verification.identifier so
            // a database read cannot be replayed directly.
            storeToken: "hashed",
            sendMagicLink: async ({ email, url, token }) => {
              await magicLinkSender({ email, url, token });
            },
          }),
        ]
      : []),
    // Must stay last so Next.js Server Components/Actions receive cookies set by plugins.
    nextCookies(),
  ];

  const socialProviders =
    env.GOOGLE_CLIENT_ID !== undefined && env.GOOGLE_CLIENT_SECRET !== undefined
      ? {
          google: {
            clientId: env.GOOGLE_CLIENT_ID,
            clientSecret: env.GOOGLE_CLIENT_SECRET,
            scope: ["openid", "email", "profile"],
            // Never map Google profile pictures; databaseHooks and SQL CHECK
            // also force user.image to null.
            mapProfileToUser: () => ({ image: undefined }),
          },
        }
      : undefined;

  return betterAuth({
    appName: "Sonophile",
    baseURL: env.BETTER_AUTH_URL,
    secret: env.BETTER_AUTH_SECRET,
    trustedOrigins: [siteOrigin],
    database: prismaAdapter(getDb(), {
      provider: "postgresql",
    }),
    account: {
      // Encrypt stored OAuth tokens at rest using BETTER_AUTH_SECRET. Existing
      // plaintext tokens remain readable via Better Auth's isLikelyEncrypted check.
      encryptOAuthTokens: true,
    },
    socialProviders,
    databaseHooks: {
      user: {
        create: {
          before: async (user) => ({
            data: { ...user, image: null },
          }),
        },
        update: {
          before: async (user) => ({
            data: { ...user, image: null },
          }),
        },
      },
    },
    session: {
      expiresIn: THIRTY_DAYS_SECONDS,
      updateAge: ONE_DAY_SECONDS,
      // Disabled so account deletion and sign-out take effect immediately.
      cookieCache: {
        enabled: false,
      },
    },
    advanced: {
      useSecureCookies,
      defaultCookieAttributes: {
        httpOnly: true,
        sameSite: "lax",
        path: "/",
      },
      ipAddress: {
        // Trusted because sonophile-web accepts TCP 443 solely from Cloudflare.
        ipAddressHeaders: ["cf-connecting-ip", "x-forwarded-for"],
      },
    },
    rateLimit: {
      enabled: true,
      // Single EC2 instance; memory storage avoids extra database writes/tables.
      storage: "memory",
      window: 60,
      max: 60,
      customRules: {
        // Must precede "/sign-in/*" because Better Auth uses the first matching key.
        "/sign-in/magic-link": { window: 300, max: 5 },
        "/sign-in/*": { window: 60, max: 10 },
        "/magic-link/*": { window: 300, max: 5 },
      },
    },
    plugins,
  });
}

export type SonophileAuth = ReturnType<typeof createAuthInstance>;

const globalForAuth = globalThis as { __sonophileAuth?: SonophileAuth };

/** Returns the lazy process-wide Better Auth singleton. */
export function getAuth(): SonophileAuth {
  if (globalForAuth.__sonophileAuth === undefined) {
    globalForAuth.__sonophileAuth = createAuthInstance(getAuthEnv());
  }
  return globalForAuth.__sonophileAuth;
}

/** Clears the cached Better Auth singleton between tests. */
export function resetAuthForTests(): void {
  globalForAuth.__sonophileAuth = undefined;
}

export type ServerSessionUser = Readonly<{
  id: string;
  name: string;
  email: string;
  emailVerified: boolean;
}>;

export type ServerSession = Readonly<{
  user: ServerSessionUser;
  session: Readonly<{
    id: string;
    expiresAt: Date;
  }>;
}>;

/**
 * Reads the authenticated user session for the incoming request headers.
 * Returns `null` if signed out or if auth environment variables are not set.
 */
export async function getServerSession(
  requestHeaders: Headers,
  authInstance?: SonophileAuth,
): Promise<ServerSession | null> {
  if (authInstance === undefined && !isAuthConfigured()) {
    return null;
  }
  const auth = authInstance ?? getAuth();
  const result = await auth.api.getSession({ headers: requestHeaders });
  if (result === null) return null;
  return {
    user: {
      id: result.user.id,
      name: result.user.name,
      email: result.user.email,
      emailVerified: result.user.emailVerified,
    },
    session: {
      id: result.session.id,
      expiresAt: result.session.expiresAt,
    },
  };
}

export type AuthCapabilities = Readonly<{
  configured: boolean;
  google: boolean;
  magicLink: boolean;
}>;

/** Reports which sign-in methods are enabled in the running environment. */
export function getAuthCapabilities(): AuthCapabilities {
  if (!isAuthConfigured()) {
    return { configured: false, google: false, magicLink: false };
  }
  const env = getAuthEnv();
  return {
    configured: true,
    google:
      env.GOOGLE_CLIENT_ID !== undefined &&
      env.GOOGLE_CLIENT_SECRET !== undefined,
    magicLink: env.SES_FROM_ADDRESS !== undefined,
  };
}

export type AuthRouteDependencies = Readonly<{
  auth?: SonophileAuth;
  siteOrigin?: string;
  magicLinkEmailLimiter?: RateLimiter;
  skipExpiredCleanup?: boolean;
}>;

function normalizeMagicLinkEmail(rawBytes: Uint8Array): Readonly<{
  body: Uint8Array<ArrayBuffer> | null;
  limiterKey: string;
}> | null {
  if (rawBytes.byteLength === 0) return null;
  try {
    const parsed: unknown = JSON.parse(
      new TextDecoder("utf-8").decode(rawBytes),
    );
    if (
      typeof parsed === "object" &&
      parsed !== null &&
      "email" in parsed &&
      typeof parsed.email === "string"
    ) {
      const trimmed = parsed.email.trim();
      if (trimmed.length === 0) return null;
      return {
        body:
          trimmed === parsed.email
            ? null
            : new TextEncoder().encode(
                JSON.stringify({ ...parsed, email: trimmed }),
              ),
        limiterKey: trimmed.toLowerCase(),
      };
    }
  } catch {
    return null;
  }
  return null;
}

/**
 * Handles `/api/auth/[...all]` requests with strict origin checking and
 * `Cache-Control: no-store`. Rejects cross-origin `POST` requests (even when
 * unauthenticated, e.g. magic-link initiation) and any `GET` carrying a
 * mismatched `Origin`, while permitting top-level `GET` callbacks (Google OAuth
 * and magic-link email clicks) that omit `Origin`.
 */
export async function handleAuthRequest(
  request: Request,
  deps: AuthRouteDependencies = {},
): Promise<Response> {
  if (deps.auth === undefined && !isAuthConfigured()) {
    return apiError(
      503,
      "auth_unavailable",
      "Accounts are not configured on this server.",
    );
  }

  const siteOrigin =
    deps.siteOrigin ?? new URL(getAuthEnv().BETTER_AUTH_URL).origin;
  const method = request.method.toUpperCase();

  let forwardedRequest = request;
  if (method !== "GET" && method !== "HEAD") {
    const originError = checkOrigin(request, siteOrigin, {
      requireOrigin: true,
    });
    if (originError !== null) return originError;

    const raw = await readRawBodyWithLimit(request, MAX_AUTH_BODY_BYTES);
    if (!raw.ok) return raw.response;

    let requestBody = raw.bytes;
    if (new URL(request.url).pathname.endsWith("/sign-in/magic-link")) {
      const magicLinkEmail = normalizeMagicLinkEmail(raw.bytes);
      if (magicLinkEmail !== null) {
        if (magicLinkEmail.body !== null) {
          requestBody = magicLinkEmail.body;
        }
        const limiter = deps.magicLinkEmailLimiter ?? magicLinkEmailLimiter;
        const decision = limiter.consume(magicLinkEmail.limiterKey);
        if (!decision.allowed) {
          return rateLimitResponse(decision.retryAfterSeconds);
        }
      }
    }

    forwardedRequest = new Request(request.url, {
      method: request.method,
      headers: request.headers,
      body: requestBody.byteLength > 0 ? requestBody : undefined,
    });
  } else {
    const origin = request.headers.get("origin");
    if (origin !== null && origin !== siteOrigin) {
      return apiError(403, "invalid_origin", "Request origin is not allowed.");
    }
  }

  if (!deps.skipExpiredCleanup) {
    maybePruneExpiredAuthRows();
  }

  const auth = deps.auth ?? getAuth();
  const response = await auth.handler(forwardedRequest);
  const headers = new Headers(response.headers);
  headers.set("Cache-Control", "no-store");
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}
