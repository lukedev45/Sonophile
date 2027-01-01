import type { Metadata, Viewport } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import "./globals.css";
import { siteMetadata } from "./site";
import { SiteHeader } from "./site-header";
import { ServiceWorkerRegister } from "./sw-register";
import { TEST_MODE } from "./test-mode";
import { THEME_INIT_SCRIPT } from "./theme";

export const metadata: Metadata = {
  ...siteMetadata,
  appleWebApp: {
    capable: true,
    title: "Sonophile",
    statusBarStyle: "default",
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#fcf9f0" },
    { media: "(prefers-color-scheme: dark)", color: "#131722" },
  ],
};

// Next.js requires a default export for layouts and pages, an exception to the
// named-exports convention.
export default function RootLayout({
  children,
}: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="bg-canvas text-ink">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-accent focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-accent-ink"
        >
          Skip to main content
        </a>
        {/* Says plainly when a build is a test build, so one is never
            mistaken for the real site. */}
        {TEST_MODE && (
          <p className="bg-test-banner-bg px-4 py-1 text-center text-sm text-test-banner-ink">
            Test build: the same questions every time, and no sound.
          </p>
        )}
        <SiteHeader />
        <ServiceWorkerRegister />
        {children}
        <footer className="mx-auto flex max-w-2xl flex-wrap items-center justify-between gap-2 px-6 py-8 text-xs text-ink-muted">
          <p>
            {/* CC BY licenses require attribution wherever the samples are used. */}
            Samples: Salamander Grand Piano by Alexander Holm (
            <a
              className="underline"
              href="https://creativecommons.org/licenses/by/3.0/"
            >
              CC BY 3.0
            </a>
            ) ·{" "}
            <a
              className="underline"
              href="https://github.com/sfzinstruments/jlearman.jRhodes3d"
            >
              jRhodes3d
            </a>{" "}
            by Jeff Learman (
            <a
              className="underline"
              href="https://creativecommons.org/licenses/by/4.0/"
            >
              CC BY 4.0
            </a>
            )
          </p>
          <Link href="/privacy" className="underline">
            Privacy
          </Link>
        </footer>
      </body>
    </html>
  );
}
