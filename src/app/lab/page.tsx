import type { Metadata } from "next";
import { DEFAULT_INSTRUMENT } from "@/audio";
import { Lab } from "./lab";

export const metadata: Metadata = {
  // The root layout's template makes this "Lab · Sonophile".
  title: "Lab",
  // A development page: kept out of search results and linked from nowhere.
  robots: { index: false, follow: false },
};

// Next.js requires a default export for pages, an exception to the
// named-exports convention.
export default function LabPage() {
  return <Lab instrument={DEFAULT_INSTRUMENT} />;
}
