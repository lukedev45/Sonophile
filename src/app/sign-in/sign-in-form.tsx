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
        <p className="rounded-lg border border-border bg-surface-subtle p-4 text-sm text-ink-secondary">
          Sign-in is not configured in this environment. You can still practise
          as a guest.
        </p>
      )}

      {configured && googleEnabled && (
        <button
          type="button"
          disabled={busy}
          onClick={() => void handleGoogleSignIn()}
          className="flex min-h-11 w-full items-center justify-center rounded-lg bg-accent px-4 py-2.5 text-base font-medium text-accent-ink hover:bg-accent-hover disabled:opacity-50"
        >
          Continue with Google
        </button>
      )}

      {configured && googleEnabled && magicLinkEnabled && (
        <div className="flex items-center gap-3 text-xs text-ink-muted">
          <hr className="flex-1 border-border" />
          <span>or</span>
          <hr className="flex-1 border-border" />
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
            className="min-h-11 rounded-lg border border-border-strong bg-surface px-3 py-2 text-base text-ink placeholder:text-ink-muted"
          />
          <button
            type="submit"
            disabled={busy}
            className="flex min-h-11 w-full items-center justify-center rounded-lg border border-accent bg-surface px-4 py-2.5 text-base font-medium text-ink hover:bg-surface-subtle disabled:opacity-50"
          >
            {busy ? "Sending..." : "Email me a sign-in link"}
          </button>
        </form>
      )}

      {sentTo !== null && (
        <p
          role="status"
          className="rounded-lg border border-success-border bg-success-bg p-4 text-sm text-success-ink"
        >
          Check {sentTo} for your single-use sign-in link. It expires in 10
          minutes.
        </p>
      )}

      {error !== null && (
        <p
          role="alert"
          className="rounded-lg border border-danger-border bg-danger-bg p-4 text-sm text-danger-ink"
        >
          {error}
        </p>
      )}

      <p className="text-sm text-ink-muted">
        Read our{" "}
        <Link href="/privacy" className="underline">
          privacy notice
        </Link>{" "}
        to see what we store and how to delete your account at any time.
      </p>
    </div>
  );
}
