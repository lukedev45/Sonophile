import Link from "next/link";
import { TAGLINE } from "./site";

// Next.js requires a default export for pages, an exception to the
// named-exports convention.
export default function HomePage() {
  return (
    <main className="mx-auto max-w-md px-4 py-20 sm:py-28">
      {/* CI's docker job checks the served home page for this exact heading. */}
      <h1 className="text-4xl font-bold">Sonophile</h1>
      <p className="mt-4 text-lg text-gray-700">{TAGLINE}</p>
      <Link
        href="/practice"
        className="mt-8 inline-flex min-h-11 items-center justify-center rounded-lg bg-black px-6 py-3 text-lg font-medium text-white"
      >
        Start practising
      </Link>
    </main>
  );
}
