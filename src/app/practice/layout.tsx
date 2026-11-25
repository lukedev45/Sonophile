import type { ReactNode } from "react";
import { PlayerProvider } from "./player-provider";

// Next.js requires a default export for layouts, an exception to the
// named-exports convention.
export default function PracticeLayout({
  children,
}: Readonly<{ children: ReactNode }>) {
  return <PlayerProvider instrument="piano">{children}</PlayerProvider>;
}
