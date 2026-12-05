"use client";

import Link from "next/link";
import { type FormEvent, useState } from "react";
import { authClient } from "../auth-client";

export type SignInFormProps = Readonly<{
  configured: boolean;
  googleEnabled: boolean;
  magicLinkEnabled: boolean;
}>;

export function SignInForm({
  configured,
  googleEnabled,
  magicLinkEnabled,
}: SignInFormProps) {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleGoogleSignIn(): Promise<void> {
    setBusy(true);
    setError(null);
    const result = await authClient.signIn.social({
      provider: "google",
      callbackURL: "/practice",
    });
    if (result.error) {
      setError(result.error.message ?? "Could not start Google sign-in.");
      setBusy(false);
    }
  }

  async function handleMagicLinkSubmit(
    event: FormEvent<HTMLFormElement>,
  ): Promise<void> {
    event.preventDefault();
    const trimmed = email.trim();
    if (!trimmed) return;
    setBusy(true);
    setError(null);
    setSentTo(null);

    const result = await authClient.signIn.magicLink({
      email: trimmed,
      callbackURL: "/practice",
    });

    setBusy(false);
    if (result.error) {
      setError(result.error.message ?? "Could not send a sign-in link.");
      return;
    }
    setSentTo(trimmed);
    setEmail("");
  }

  return (
    <div className="grid gap-6">
      {!configured && (
        <p className="rounded-lg border border-gray-300 bg-gray-50 p-4 text-sm text-gray-700">
          Sign-in is not configured in this environment. You can still practise
          as a guest.
        </p>
      )}

      {configured && googleEnabled && (
        <button
          type="button"
          disabled={busy}
          onClick={() => void handleGoogleSignIn()}
          className="flex min-h-11 w-full items-center justify-center rounded-lg bg-black px-4 py-2.5 text-base font-medium text-white disabled:opacity-50"
        >
          Continue with Google
        </button>
      )}

      {configured && googleEnabled && magicLinkEnabled && (
        <div className="flex items-center gap-3 text-xs text-gray-600">
          <hr className="flex-1 border-gray-200" />
          <span>or</span>
          <hr className="flex-1 border-gray-200" />
        </div>
      )}

      {configured && magicLinkEnabled && (
        <form
          onSubmit={(event) => void handleMagicLinkSubmit(event)}
          className="grid gap-3"
        >
          <label htmlFor="sign-in-email" className="text-sm font-medium">
            Email sign-in link
          </label>
          <input
            id="sign-in-email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="you@example.com"
            className="min-h-11 rounded-lg border border-gray-300 px-3 py-2 text-base"
          />
          <button
            type="submit"
            disabled={busy}
            className="flex min-h-11 w-full items-center justify-center rounded-lg border border-gray-900 px-4 py-2.5 text-base font-medium text-gray-900 hover:bg-gray-50 disabled:opacity-50"
          >
            {busy ? "Sending..." : "Email me a sign-in link"}
          </button>
        </form>
      )}

      {sentTo !== null && (
        <p
          role="status"
          className="rounded-lg border border-green-300 bg-green-50 p-4 text-sm text-green-900"
        >
          Check {sentTo} for your single-use sign-in link. It expires in 10
          minutes.
        </p>
      )}

      {error !== null && (
        <p
          role="alert"
          className="rounded-lg border border-red-300 bg-red-50 p-4 text-sm text-red-900"
        >
          {error}
        </p>
      )}

      <p className="text-sm text-gray-600">
        Read our{" "}
        <Link href="/privacy" className="underline">
          privacy notice
        </Link>{" "}
        to see what we store and how to delete your account at any time.
      </p>
    </div>
  );
}
