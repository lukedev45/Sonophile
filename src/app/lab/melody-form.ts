import { MAX_SEED, type DegreeNumber, type MelodyRecipe } from "@/theory";

/** The lab's melody controls, with degrees as numbers so they suit any mode. */
export type MelodyForm = Readonly<{
  length: number;
  degrees: readonly DegreeNumber[];
  low: number;
  high: number;
  maxMove: number;
  /** Empty means any allowed degree. */
  startDegrees: readonly DegreeNumber[];
  /** Empty means any allowed degree. */
  endDegrees: readonly DegreeNumber[];
  allowRepeats: boolean;
}>;

export const DEGREE_NUMBERS: readonly DegreeNumber[] = [1, 2, 3, 4, 5, 6, 7];

export function formFromRecipe(recipe: MelodyRecipe): MelodyForm {
  return {
    length: recipe.length,
    degrees: recipe.degrees,
    low: recipe.range.low,
    high: recipe.range.high,
    maxMove: recipe.maxMove,
    startDegrees: recipe.startDegrees ?? [],
    endDegrees: recipe.endDegrees ?? [],
    allowRepeats: recipe.allowRepeats ?? false,
  };
}

export function recipeFromForm(form: MelodyForm): MelodyRecipe {
  return {
    length: form.length,
    degrees: form.degrees,
    range: { low: form.low, high: form.high },
    maxMove: form.maxMove,
    startDegrees:
      form.startDegrees.length === 0 ? undefined : form.startDegrees,
    endDegrees: form.endDegrees.length === 0 ? undefined : form.endDegrees,
    allowRepeats: form.allowRepeats,
  };
}

/** Adds or removes a degree number, keeping the list in order. */
export function toggleDegree(
  list: readonly DegreeNumber[],
  number: DegreeNumber,
): DegreeNumber[] {
  return list.includes(number)
    ? list.filter((value) => value !== number)
    : [...list, number].sort((a, b) => a - b);
}

/**
 * A random seed from 0 to MAX_SEED. The app picks seeds with the browser's
 * cryptographic generator, outside src/theory/, which only ever receives them.
 */
export function randomSeed(
  fill: (array: Uint32Array) => Uint32Array = (array) =>
    crypto.getRandomValues(array),
): number {
  const [value = 0] = fill(new Uint32Array(1));
  // Dropping the lowest bit leaves 31 random bits: 0 to 2^31 - 1.
  return value >>> 1;
}

/** The next seed, wrapping from the largest back to 0. */
export function nextSeed(seed: number): number {
  return seed >= MAX_SEED ? 0 : seed + 1;
}

/** A seed typed by a person, or undefined if it is not one. */
export function parseSeed(text: string): number | undefined {
  if (!/^[0-9]+$/.test(text.trim())) return undefined;
  const seed = Number(text.trim());
  return seed <= MAX_SEED ? seed : undefined;
}
