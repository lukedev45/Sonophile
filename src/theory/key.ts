import { formatMode, type ModeName, parseMode } from "./mode";
import { parseError } from "./parse-error";
import {
  formatPitchClass,
  type PitchClass,
  parsePitchClass,
} from "./pitch-class";

/** A tonic and a mode, written as in "F# major" or "G# harmonic minor". */
export type Key = Readonly<{
  tonic: PitchClass;
  mode: ModeName;
}>;

export function parseKey(text: string): Key {
  // Split at the first space only: mode names such as "harmonic minor"
  // contain spaces themselves.
  const space = text.indexOf(" ");
  if (space === -1) {
    throw parseError(
      "key",
      text,
      'expected a tonic and a mode separated by a space, as in "F# major"',
    );
  }
  return {
    tonic: parsePitchClass(text.slice(0, space)),
    mode: parseMode(text.slice(space + 1)),
  };
}

export function formatKey(key: Key): string {
  return `${formatPitchClass(key.tonic)} ${formatMode(key.mode)}`;
}
