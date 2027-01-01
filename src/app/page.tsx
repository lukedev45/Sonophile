import { DEFAULT_INSTRUMENT } from "@/audio";
import { HomeAction } from "./home-action";
import { HomeTaster } from "./home-taster";
import { TAGLINE } from "./site";
import { SonophileLogo } from "./sonophile-logo";

// Next.js requires a default export for pages, an exception to the
// named-exports convention.
export default function HomePage() {
  return (
    <main
      id="main-content"
      tabIndex={-1}
      className="mx-auto max-w-md px-4 py-14 sm:py-20"
    >
      <div className="flex items-center gap-3">
        <SonophileLogo className="size-11 shrink-0" />
        {/* CI's docker job checks the served home page for this exact heading. */}
        <h1 className="text-4xl font-bold">Sonophile</h1>
      </div>
      <p className="mt-4 text-lg text-ink-secondary">{TAGLINE}</p>
      <HomeAction />
      <HomeTaster instrument={DEFAULT_INSTRUMENT} />
    </main>
  );
}
