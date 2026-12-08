import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getAuthCapabilities, getServerSession } from "@/server/auth";
import { SignInForm } from "./sign-in-form";

export const metadata: Metadata = { title: "Sign in" };
export const dynamic = "force-dynamic";

// Next.js requires a default export for pages, an exception to the
// named-exports convention.
export default async function SignInPage() {
  const session = await getServerSession(await headers());
  if (session !== null) {
    redirect("/practice");
  }

  const capabilities = getAuthCapabilities();

  return (
    <main
      id="main-content"
      tabIndex={-1}
      className="mx-auto max-w-md px-4 py-12"
    >
      <h1 className="text-3xl font-bold">Sign in</h1>
      <p className="mt-2 text-ink-secondary">
        Sign in to keep your practice progress synced across devices. Signing in
        is optional — you can keep practising without an account.
      </p>
      <div className="mt-8">
        <SignInForm
          configured={capabilities.configured}
          googleEnabled={capabilities.google}
          magicLinkEnabled={capabilities.magicLink}
        />
      </div>
    </main>
  );
}
