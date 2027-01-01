"use client";

import {
  INSTRUMENT_IDS,
  instrumentDisplayName,
  type InstrumentId,
} from "@/audio";

type Props = Readonly<{
  instrument: InstrumentId;
  disabled?: boolean;
  onSelect: (next: InstrumentId) => void;
}>;

/**
 * Compact practice-level segmented picker for switching between registered
 * instruments without leaving the session or crowding the site header.
 */
export function InstrumentPicker({
  instrument,
  disabled = false,
  onSelect,
}: Props) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-surface-subtle px-3 py-2 text-xs">
      <span className="font-medium text-ink-secondary">Instrument</span>
      <div
        role="group"
        aria-label="Instrument"
        className="inline-flex flex-wrap items-center rounded-md border border-border-strong bg-surface p-0.5"
      >
        {INSTRUMENT_IDS.map((id) => {
          const active = id === instrument;
          return (
            <button
              key={id}
              type="button"
              aria-pressed={active}
              disabled={disabled}
              onClick={() => onSelect(id)}
              className={
                active
                  ? "min-h-8 rounded-sm bg-accent px-2.5 py-1 font-medium text-accent-ink disabled:opacity-60"
                  : "min-h-8 rounded-sm px-2.5 py-1 font-medium text-ink-secondary hover:text-ink disabled:opacity-60"
              }
            >
              {instrumentDisplayName(id)}
            </button>
          );
        })}
      </div>
    </div>
  );
}
