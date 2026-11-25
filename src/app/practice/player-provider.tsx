"use client";

import { createContext, type ReactNode, use, useState } from "react";
import { createTonePlayer, type InstrumentId, type Player } from "@/audio";

const PlayerContext = createContext<Player | null>(null);

/**
 * One player for every practice page. It lives in the practice layout, which
 * stays mounted when moving between levels, so the piano loads once and one
 * audio context serves every session. Creating it loads nothing: that waits
 * for the first Start tap.
 */
export function PlayerProvider({
  instrument,
  children,
}: Readonly<{ instrument: InstrumentId; children: ReactNode }>) {
  const [player] = useState(() => createTonePlayer(instrument));
  return <PlayerContext value={player}>{children}</PlayerContext>;
}

/** The practice pages' player. Throws outside a PlayerProvider. */
export function usePlayer(): Player {
  const player = use(PlayerContext);
  if (player === null) {
    throw new Error("usePlayer needs a PlayerProvider above it");
  }
  return player;
}
