import "server-only";
import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { nextCookies } from "better-auth/next-js";
import { magicLink } from "better-auth/plugins/magic-link";
import { getDb } from "./db";
import { sendMagicLinkEmail } from "./email";
import { type AuthEnv, getAuthEnv, isAuthConfigured } from "./env";
import {
  apiError,
  checkOrigin,
  MAX_AUTH_BODY_BYTES,
  readRawBodyWithLimit,
} from "./http";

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
}>;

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

    forwardedRequest = new Request(request.url, {
      method: request.method,
      headers: request.headers,
      body: raw.bytes.byteLength > 0 ? raw.bytes : undefined,
    });
  } else {
    const origin = request.headers.get("origin");
    if (origin !== null && origin !== siteOrigin) {
      return apiError(403, "invalid_origin", "Request origin is not allowed.");
    }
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
