import type { Metadata } from "next";
import { Lab } from "./lab";

export const metadata: Metadata = {
  title: "Lab · Sonophile",
  // A development page: kept out of search results and linked from nowhere.
  robots: { index: false, follow: false },
};

// Next.js requires a default export for pages, an exception to the
// named-exports convention.
export default function LabPage() {
  return <Lab instrument="piano" />;
}
