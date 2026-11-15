import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "Sonophile",
  description: "Ear training for those who want to master relative pitch",
};

// Next.js requires a default export for layouts and pages, an exception to the
// named-exports convention.
export default function RootLayout({
  children,
}: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
