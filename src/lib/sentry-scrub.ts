import type { ErrorEvent } from "@sentry/nextjs";
import { z } from "zod";

const SENSITIVE_HEADERS = new Set([
  "authorization",
  "cookie",
  "set-cookie",
  "proxy-authorization",
  "x-forwarded-for",
  "x-real-ip",
  "cf-connecting-ip",
  "true-client-ip",
  "forwarded",
]);

const EMAIL_PATTERN = /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi;

const euSentryDsnSchema = z
  .string()
  .trim()
  .url()
  .refine((value) => {
    const parsed = new URL(value);
    return (
      parsed.protocol === "https:" &&
      (parsed.hostname === "ingest.de.sentry.io" ||
        parsed.hostname.endsWith(".ingest.de.sentry.io"))
    );
  }, "Sentry DSN must use Sentry's EU ingest host (*.ingest.de.sentry.io)");

/**
 * Parses an optional Sentry DSN and enforces that it points to Sentry's EU data
 * region (`*.ingest.de.sentry.io`). Returns `undefined` when unset or blank so
 * local dev, tests and CI builds run cleanly with Sentry disabled.
 */
export function parseSentryDsn(raw: string | undefined): string | undefined {
  if (raw === undefined || raw.trim() === "") return undefined;
  return euSentryDsnSchema.parse(raw);
}

function redactEmails(value: string): string {
  return value.replace(EMAIL_PATTERN, "[redacted-email]");
}

function scrubHeaders(
  headers: Readonly<Record<string, string>>,
): Record<string, string> {
  const cleaned: Record<string, string> = {};
  for (const [key, value] of Object.entries(headers)) {
    if (SENSITIVE_HEADERS.has(key.toLowerCase())) continue;
    cleaned[key] = redactEmails(value);
  }
  return cleaned;
}

/**
 * Strips all personally identifiable information (user identity, IP addresses,
 * cookies, auth headers, request bodies/query strings and email-like strings)
 * before an error event leaves Sonophile for Sentry EU.
 */
export function scrubSentryEvent(event: ErrorEvent): ErrorEvent {
  const scrubbed: ErrorEvent = { ...event };
  delete scrubbed.user;

  if (scrubbed.request !== undefined) {
    const nextRequest = { ...scrubbed.request };
    delete nextRequest.cookies;
    delete nextRequest.data;
    delete nextRequest.query_string;
    delete nextRequest.env;
    if (nextRequest.headers !== undefined) {
      nextRequest.headers = scrubHeaders(nextRequest.headers);
    }
    if (typeof nextRequest.url === "string") {
      try {
        const parsed = new URL(nextRequest.url);
        parsed.search = "";
        parsed.hash = "";
        nextRequest.url = redactEmails(parsed.toString());
      } catch {
        nextRequest.url = redactEmails(nextRequest.url.split("?")[0] ?? "");
      }
    }
    scrubbed.request = nextRequest;
  }

  if (typeof scrubbed.message === "string") {
    scrubbed.message = redactEmails(scrubbed.message);
  }

  if (scrubbed.exception?.values !== undefined) {
    scrubbed.exception = {
      ...scrubbed.exception,
      values: scrubbed.exception.values.map((item) =>
        typeof item.value === "string"
          ? { ...item, value: redactEmails(item.value) }
          : item,
      ),
    };
  }

  if (scrubbed.breadcrumbs !== undefined) {
    scrubbed.breadcrumbs = scrubbed.breadcrumbs.map((crumb) => {
      const nextCrumb = { ...crumb };
      if (typeof nextCrumb.message === "string") {
        nextCrumb.message = redactEmails(nextCrumb.message);
      }
      if (nextCrumb.data !== undefined) {
        const nextData: Record<string, unknown> = {};
        for (const [key, val] of Object.entries(nextCrumb.data)) {
          nextData[key] = typeof val === "string" ? redactEmails(val) : val;
        }
        nextCrumb.data = nextData;
      }
      return nextCrumb;
    });
  }

  return scrubbed;
}
