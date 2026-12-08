"use client";

import * as Sentry from "@sentry/nextjs";
import { useEffect } from "react";
import "./globals.css";
import { THEME_INIT_SCRIPT } from "./theme";

type Props = Readonly<{
  error: Error & { digest?: string };
  reset: () => void;
}>;

// Next.js requires a default export for global-error.tsx, an exception to the
// named-exports convention.
export default function GlobalError({ error, reset }: Props) {
  useEffect(() => {
    Sentry.captureException(error);
  }, [error]);

  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="mx-auto max-w-md bg-canvas px-4 py-16 font-sans text-ink">
        <main>
          <h1 className="text-2xl font-bold">Something went wrong</h1>
          <p className="mt-3 text-ink-secondary">
            An unexpected error stopped this page from loading. You can try
            again now.
          </p>
          <button
            type="button"
            onClick={reset}
            className="mt-6 inline-flex min-h-11 items-center justify-center rounded-lg bg-accent px-4 py-2 text-sm font-medium text-accent-ink hover:bg-accent-hover"
          >
            Try again
          </button>
        </main>
      </body>
    </html>
  );
}
