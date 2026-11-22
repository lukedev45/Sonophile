import { parseError } from "./parse-error";
import { parseScaleDegree, type ScaleDegree } from "./scale-degree";

export const MODE_NAMES = [
  "major",
  "dorian",
  "phrygian",
  "lydian",
  "mixolydian",
  "minor",
  "locrian",
  "harmonic minor",
  "melodic minor",
] as const;

export type ModeName = (typeof MODE_NAMES)[number];

// Each mode is defined by its seven degrees, relative to the major scale on the
// same tonic. Written as text so it reads like the table in Brief 1.1.
// "minor" is natural minor; "melodic minor" is its ascending form.
const MODE_DEGREES: Readonly<Record<ModeName, string>> = {
  major: "1 2 3 4 5 6 7",
  dorian: "1 2 b3 4 5 6 b7",
  phrygian: "1 b2 b3 4 5 b6 b7",
  lydian: "1 2 3 #4 5 6 7",
  mixolydian: "1 2 3 4 5 6 b7",
  minor: "1 2 b3 4 5 b6 b7",
  locrian: "1 b2 b3 4 b5 b6 b7",
  "harmonic minor": "1 2 b3 4 5 b6 7",
  "melodic minor": "1 2 b3 4 5 6 7",
};

/** The mode's seven degrees, from 1 up. */
export function modeDegrees(mode: ModeName): readonly ScaleDegree[] {
  return MODE_DEGREES[mode].split(" ").map(parseScaleDegree);
}

export function parseMode(text: string): ModeName {
  const mode = MODE_NAMES.find((candidate) => candidate === text);
  if (mode === undefined) {
    throw parseError(
      "mode",
      text,
      `expected one of ${MODE_NAMES.join(", ")} (in lower case)`,
    );
  }
  return mode;
}

export function formatMode(mode: ModeName): string {
  return mode;
}
