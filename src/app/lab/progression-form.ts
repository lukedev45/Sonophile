import {
  diatonicTriads,
  formatRomanNumeral,
  type ModeName,
  type ProgressionRecipe,
} from "@/theory";

/** The lab's progression controls. */
export type ProgressionForm = Readonly<{
  length: number;
  chords: readonly string[];
  /** Empty means any allowed chord. */
  startChords: readonly string[];
  /** Empty means any allowed chord. */
  endChords: readonly string[];
  allowRepeats: boolean;
}>;

export function formFromProgressionRecipe(
  recipe: ProgressionRecipe,
): ProgressionForm {
  return {
    length: recipe.length,
    chords: recipe.chords,
    startChords: recipe.startChords ?? [],
    endChords: recipe.endChords ?? [],
    allowRepeats: recipe.allowRepeats ?? false,
  };
}

export function recipeFromProgressionForm(
  form: ProgressionForm,
): ProgressionRecipe {
  return {
    length: form.length,
    chords: form.chords,
    startChords: form.startChords.length === 0 ? undefined : form.startChords,
    endChords: form.endChords.length === 0 ? undefined : form.endChords,
    allowRepeats: form.allowRepeats,
  };
}

/** Adds or removes a numeral, keeping the list in the mode's scale order. */
export function toggleNumeral(
  list: readonly string[],
  numeral: string,
  order: readonly string[],
): string[] {
  if (list.includes(numeral)) {
    return list.filter((value) => value !== numeral);
  }
  const rank = (value: string) => {
    const index = order.indexOf(value);
    return index === -1 ? order.length : index;
  };
  return [...list, numeral].sort((a, b) => rank(a) - rank(b));
}

/** A 4-chord starting form using degrees 1, 4, 5 and 6 of `mode`. */
export function defaultProgressionForm(mode: ModeName): ProgressionForm {
  const numerals = diatonicTriads(mode).map(formatRomanNumeral);
  const picks = [0, 3, 4, 5]
    .map((index) => numerals[index])
    .filter((numeral): numeral is string => numeral !== undefined);
  const first = picks[0];
  return {
    length: 4,
    chords: picks,
    startChords: first === undefined ? [] : [first],
    endChords: [],
    allowRepeats: false,
  };
}
