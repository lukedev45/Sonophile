"use client";

import * as Sentry from "@sentry/nextjs";
import { useEffect } from "react";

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
    <html lang="en">
      <body className="mx-auto max-w-md px-4 py-16 font-sans text-gray-900">
        <main>
          <h1 className="text-2xl font-bold">Something went wrong</h1>
          <p className="mt-3 text-gray-700">
            An unexpected error stopped this page from loading. You can try
            again now.
          </p>
          <button
            type="button"
            onClick={reset}
            className="mt-6 inline-flex min-h-11 items-center justify-center rounded-lg bg-black px-4 py-2 text-sm font-medium text-white"
          >
            Try again
          </button>
        </main>
      </body>
    </html>
  );
}
