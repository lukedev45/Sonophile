"use client";

import Link from "next/link";
import { authClient } from "./auth-client";

/**
 * Compact top navigation bar. Renders safely on static pages without touching
 * the database at build time; switches "Sign in" to the user's account link
 * once a session is present.
 */
export function SiteHeader() {
  const { data } = authClient.useSession();
  const user = data?.user;

  return (
    <header className="border-b border-gray-200">
      <nav
        aria-label="Primary"
        className="mx-auto flex max-w-2xl items-center justify-between gap-4 px-4 py-3 text-sm"
      >
        <div className="flex items-center gap-5">
          <Link href="/" className="font-semibold text-gray-900">
            Sonophile
          </Link>
          <Link href="/practice" className="text-gray-700 hover:text-black">
            Practice
          </Link>
        </div>
        <div>
          {user ? (
            <Link
              href="/account"
              className="inline-flex min-h-9 items-center rounded-md border border-gray-300 px-3 py-1.5 font-medium text-gray-900 hover:bg-gray-50"
            >
              {user.name || user.email}
            </Link>
          ) : (
            <Link
              href="/sign-in"
              className="inline-flex min-h-9 items-center rounded-md border border-gray-300 px-3 py-1.5 font-medium text-gray-900 hover:bg-gray-50"
            >
              Sign in
            </Link>
          )}
        </div>
      </nav>
    </header>
  );
}
