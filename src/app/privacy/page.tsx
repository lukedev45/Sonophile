import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Privacy" };

// Next.js requires a default export for pages, an exception to the
// named-exports convention.
export default function PrivacyPage() {
  return (
    <main className="mx-auto max-w-2xl px-4 py-12">
      <h1 className="text-3xl font-bold">Privacy notice</h1>
      <p className="mt-3 text-sm text-gray-600">
        Last updated: 3 December 2026
      </p>
      <p className="mt-4 text-gray-800">
        Sonophile is an ear-training web app run by Luke Devlin. Signing in is
        optional: if you practise as a guest, your attempts stay in your
        browser&apos;s local storage and are never sent to our server.
      </p>

      <section className="mt-8 grid gap-2">
        <h2 className="text-xl font-semibold">What we store</h2>
        <p className="text-gray-800">
          When you create an account or sign in, we store:
        </p>
        <ul className="list-disc space-y-1 pl-6 text-gray-800">
          <li>Your name and email address.</li>
          <li>
            Your sign-in method (Google account identifier or single-use email
            sign-in token) and active session details (session expiry, IP
            address and browser user agent) to keep your account secure.
          </li>
          <li>
            Your ear-training practice attempts (level, question seed, key,
            answers, replay counts, response time, session kind, timestamps and
            your browser&apos;s IANA time zone so daily streaks match your local
            day).
          </li>
          <li>
            Your chosen daily session goal (1, 2 or 3 sessions) and latest time
            zone.
          </li>
        </ul>
        <p className="mt-2 text-gray-800">
          We do <strong>not</strong> store your Google profile picture. We do
          not run analytics, advertising trackers or third-party tracking
          scripts, and we never send marketing or reminder emails.
        </p>
      </section>

      <section className="mt-8 grid gap-2">
        <h2 className="text-xl font-semibold">Why we store it</h2>
        <p className="text-gray-800">
          We use this data solely to sign you in and sync your ear-training
          progress across your devices (providing the service you asked for).
          When you request an email sign-in link, your email address is passed
          to Amazon SES solely to deliver that one-time link.
        </p>
      </section>

      <section className="mt-8 grid gap-2">
        <h2 className="text-xl font-semibold">Cookies</h2>
        <p className="text-gray-800">
          When you sign in, Sonophile sets one strictly necessary session cookie
          (HttpOnly, Secure and SameSite=Lax) to keep you signed in for up to 30
          days while active. We set no advertising or analytics cookies.
        </p>
      </section>

      <section className="mt-8 grid gap-2">
        <h2 className="text-xl font-semibold">Where your data is held</h2>
        <p className="text-gray-800">
          Your account and practice data are stored in an encrypted Amazon RDS
          PostgreSQL database in AWS&apos;s Europe (Stockholm) region (
          <code>eu-north-1</code>). Web traffic passes through Cloudflare for
          TLS and DDoS protection, and email sign-in links are sent via Amazon
          SES in <code>eu-north-1</code>.
        </p>
      </section>

      <section className="mt-8 grid gap-2">
        <h2 className="text-xl font-semibold">How long we keep it</h2>
        <p className="text-gray-800">
          We keep your account and practice history for as long as you keep your
          account open. Expired sessions and used sign-in links are removed
          automatically. Automated encrypted database backups are kept for 7
          days before cycling out.
        </p>
      </section>

      <section className="mt-8 grid gap-2">
        <h2 className="text-xl font-semibold">
          Downloading or deleting your data
        </h2>
        <p className="text-gray-800">
          You can download a complete JSON copy of your profile and practice
          attempts, or permanently delete your account (including your profile,
          sessions and all attempts), at any time from your{" "}
          <Link href="/account" className="underline">
            Account page
          </Link>
          . Deletion takes effect immediately.
        </p>
      </section>

      <section className="mt-8 grid gap-2">
        <h2 className="text-xl font-semibold">Contact</h2>
        <p className="text-gray-800">
          For any privacy question or data request, email{" "}
          <a href="mailto:privacy@sonophile.co.uk" className="underline">
            privacy@sonophile.co.uk
          </a>
          . If you are in the UK, you also have the right to raise a concern
          with the Information Commissioner&apos;s Office (ICO).
        </p>
      </section>
    </main>
  );
}
