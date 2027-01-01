"use client";

import {
  createContext,
  type ReactNode,
  use,
  useCallback,
  useState,
} from "react";
import {
  createFakePlayer,
  createTonePlayer,
  DEFAULT_INSTRUMENT,
  type InstrumentId,
  type Player,
} from "@/audio";
import {
  setInstrumentPreference,
  useInstrumentPreference,
} from "../instrument-preference";
import { TEST_MODE } from "../test-mode";

type PlayerContextValue = Readonly<{
  instrument: InstrumentId;
  player: Player;
  setInstrument: (next: InstrumentId) => void;
}>;

const PlayerContext = createContext<PlayerContextValue | null>(null);

function makePlayer(instrument: InstrumentId): Player {
  // A test build plays nothing: each sound "finishes" at once.
  return TEST_MODE
    ? createFakePlayer(instrument, { finishesItself: true })
    : createTonePlayer(instrument);
}

/**
 * Provides one cached player per instrument across all practice pages. Lives
 * in the practice layout, which stays mounted between levels so loaded
 * instruments stay warm and the AudioContext stays shared. Creating players
 * loads nothing until the first Start tap.
 */
export function PlayerProvider({
  instrument: initialInstrument = DEFAULT_INSTRUMENT,
  children,
}: Readonly<{ instrument?: InstrumentId; children: ReactNode }>) {
  const preference = useInstrumentPreference();
  const [players] = useState<Map<InstrumentId, Player>>(
    () => new Map([[initialInstrument, makePlayer(initialInstrument)]]),
  );

  let activePlayer = players.get(preference);
  if (activePlayer === undefined) {
    activePlayer = makePlayer(preference);
    players.set(preference, activePlayer);
  }

  const setInstrument = useCallback(
    (next: InstrumentId) => {
      if (next === preference) return;
      activePlayer.stop();
      setInstrumentPreference(next);
    },
    [activePlayer, preference],
  );

  return (
    <PlayerContext
      value={{ instrument: preference, player: activePlayer, setInstrument }}
    >
      {children}
    </PlayerContext>
  );
}

/** The active practice instrument's player. Throws outside a PlayerProvider. */
export function usePlayer(): Player {
  const context = use(PlayerContext);
  if (context === null) {
    throw new Error("usePlayer needs a PlayerProvider above it");
  }
  return context.player;
}

/** The selected instrument and setter for switching instruments in practice. */
export function usePracticeInstrument(): Readonly<{
  instrument: InstrumentId;
  setInstrument: (next: InstrumentId) => void;
}> {
  const context = use(PlayerContext);
  if (context === null) {
    throw new Error("usePracticeInstrument needs a PlayerProvider above it");
  }
  return {
    instrument: context.instrument,
    setInstrument: context.setInstrument,
  };
}
