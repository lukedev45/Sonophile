import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "Sonophile",
  description: "We are the Ear training professionals!",
};

// Next.js requires a default export for layouts and pages, an exception to the
// named-exports convention.
export default function RootLayout({
  children,
}: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="en">
      <body>
        {children}
        <footer className="mx-auto max-w-2xl px-6 py-8 text-xs text-gray-500">
          {/* CC BY 3.0 requires credit wherever the samples are used. */}
          Piano samples: Salamander Grand Piano by Alexander Holm,{" "}
          <a
            className="underline"
            href="https://creativecommons.org/licenses/by/3.0/"
          >
            CC BY 3.0
          </a>
        </footer>
      </body>
    </html>
  );
}
