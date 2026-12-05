import * as Sentry from "@sentry/nextjs";
import { parseSentryDsn, scrubSentryEvent } from "@/lib/sentry-scrub";

const dsn = parseSentryDsn(process.env.NEXT_PUBLIC_SENTRY_DSN);

Sentry.init({
  dsn,
  enabled: dsn !== undefined,
  // Sentry v11 collects userInfo, cookies, headers, bodies and query params by
  // default; explicitly disable every PII category and also scrub in beforeSend.
  dataCollection: {
    userInfo: false,
    cookies: false,
    httpHeaders: false,
    httpBodies: [],
    urlQueryParams: false,
  },
  tracesSampleRate: 0,
  replaysSessionSampleRate: 0,
  replaysOnErrorSampleRate: 0,
  beforeSend: scrubSentryEvent,
});
