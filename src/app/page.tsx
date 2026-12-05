import { HomeAction } from "./home-action";
import { TAGLINE } from "./site";

// Next.js requires a default export for pages, an exception to the
// named-exports convention.
export default function HomePage() {
  return (
    <main
      id="main-content"
      tabIndex={-1}
      className="mx-auto max-w-md px-4 py-20 sm:py-28"
    >
      {/* CI's docker job checks the served home page for this exact heading. */}
      <h1 className="text-4xl font-bold">Sonophile</h1>
      <p className="mt-4 text-lg text-gray-700">{TAGLINE}</p>
      <HomeAction />
    </main>
  );
}
