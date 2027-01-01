import { describe, expect, it } from "vitest";
import { chordAnswers, degreeAnswers } from "@/exercises";
import { describeAnswerKeys, type KeyPress, keyAction } from "./keyboard";

const DEGREES = degreeAnswers("major");
const MINOR_DEGREES = degreeAnswers("minor");
const PRIMARY_CHORDS = chordAnswers(["I", "IV", "V"]);
const ALL_SIX_CHORDS = chordAnswers(["I", "ii", "iii", "IV", "V", "vi"]);

function press(key: string, change: Partial<KeyPress> = {}): KeyPress {
  return {
    key,
    repeat: false,
    ctrlKey: false,
    metaKey: false,
    altKey: false,
    ...change,
  };
}

describe("keyAction while answering, or listening to a replay", () => {
  it.each(["answering", "listening"] as const)(
    "maps 1-7, Backspace, C and R in %s",
    (phase) => {
      for (const degree of DEGREES) {
        expect(keyAction(press(degree), phase, DEGREES)).toEqual({
          type: "enter",
          answer: degree,
        });
      }
      expect(keyAction(press("Backspace"), phase, DEGREES)).toEqual({
        type: "erase",
      });
      for (const key of ["c", "C"]) {
        expect(keyAction(press(key), phase, DEGREES)).toEqual({
          type: "replay",
          sound: "cadence",
        });
      }
      for (const key of ["r", "R"]) {
        expect(keyAction(press(key), phase, DEGREES)).toEqual({
          type: "replay",
          sound: "question",
        });
      }
    },
  );

  it("maps keys 1-7 to the matching altered degrees in minor keys", () => {
    const pairs = [
      ["1", "1"],
      ["2", "2"],
      ["3", "b3"],
      ["4", "4"],
      ["5", "5"],
      ["6", "b6"],
      ["7", "b7"],
    ] as const;
    for (const [key, answer] of pairs) {
      expect(keyAction(press(key), "answering", MINOR_DEGREES)).toEqual({
        type: "enter",
        answer,
      });
    }
  });

  it("maps keys 1-7 to modal degrees including #4 in lydian and b2 in phrygian", () => {
    expect(keyAction(press("4"), "answering", degreeAnswers("lydian"))).toEqual(
      { type: "enter", answer: "#4" },
    );
    expect(
      keyAction(press("2"), "answering", degreeAnswers("phrygian")),
    ).toEqual({ type: "enter", answer: "b2" });
    expect(
      keyAction(press("7"), "answering", degreeAnswers("mixolydian")),
    ).toEqual({ type: "enter", answer: "b7" });
    expect(keyAction(press("3"), "answering", degreeAnswers("dorian"))).toEqual(
      { type: "enter", answer: "b3" },
    );
  });

  it("ignores a number key when its degree is not in the vocabulary", () => {
    expect(
      keyAction(press("2"), "answering", ["1", "b3", "5"]),
    ).toBeUndefined();
    expect(keyAction(press("3"), "answering", ["1", "b3", "5"])).toEqual({
      type: "enter",
      answer: "b3",
    });
  });

  it.each(["answering", "listening"] as const)(
    "maps keys 1-6 to roman numerals by root degree in %s and ignores unused keys",
    (phase) => {
      const sixPairs = [
        ["1", "I"],
        ["2", "ii"],
        ["3", "iii"],
        ["4", "IV"],
        ["5", "V"],
        ["6", "vi"],
      ] as const;
      for (const [key, answer] of sixPairs) {
        expect(keyAction(press(key), phase, ALL_SIX_CHORDS)).toEqual({
          type: "enter",
          answer,
        });
      }
      expect(keyAction(press("7"), phase, ALL_SIX_CHORDS)).toBeUndefined();

      expect(keyAction(press("1"), phase, PRIMARY_CHORDS)).toEqual({
        type: "enter",
        answer: "I",
      });
      expect(keyAction(press("4"), phase, PRIMARY_CHORDS)).toEqual({
        type: "enter",
        answer: "IV",
      });
      expect(keyAction(press("5"), phase, PRIMARY_CHORDS)).toEqual({
        type: "enter",
        answer: "V",
      });
      for (const unused of ["2", "3", "6", "7"]) {
        expect(keyAction(press(unused), phase, PRIMARY_CHORDS)).toBeUndefined();
      }
    },
  );

  it("maps flat roman numerals by their root degree number", () => {
    const modal = chordAnswers(["i", "bII", "bVII"]);
    expect(keyAction(press("1"), "answering", modal)).toEqual({
      type: "enter",
      answer: "i",
    });
    expect(keyAction(press("2"), "answering", modal)).toEqual({
      type: "enter",
      answer: "bII",
    });
    expect(keyAction(press("7"), "answering", modal)).toEqual({
      type: "enter",
      answer: "bVII",
    });
    expect(keyAction(press("3"), "answering", modal)).toBeUndefined();
  });

  it("maps keys 1, 3, 4, 5, 6 and 7 to minor-key functional chords and ignores 2", () => {
    const minorChords = chordAnswers(["i", "bIII", "iv", "V", "bVI", "bVII"]);
    const pairs = [
      ["1", "i"],
      ["3", "bIII"],
      ["4", "iv"],
      ["5", "V"],
      ["6", "bVI"],
      ["7", "bVII"],
    ] as const;
    for (const [key, answer] of pairs) {
      expect(keyAction(press(key), "answering", minorChords)).toEqual({
        type: "enter",
        answer,
      });
    }
    expect(keyAction(press("2"), "answering", minorChords)).toBeUndefined();
    expect(describeAnswerKeys(minorChords)).toBe("1, 3, 4, 5, 6, 7");
  });

  it.each(["0", "8", "9", "!", "Enter", "Delete", " ", "a", "Escape"])(
    "leaves %j alone",
    (key) => {
      expect(keyAction(press(key), "answering", DEGREES)).toBeUndefined();
      expect(
        keyAction(press(key), "answering", ALL_SIX_CHORDS),
      ).toBeUndefined();
    },
  );
});

describe("keyAction in feedback", () => {
  it("maps C, R and M to hearing again", () => {
    for (const vocabulary of [DEGREES, ALL_SIX_CHORDS]) {
      expect(keyAction(press("c"), "feedback", vocabulary)).toEqual({
        type: "hear",
        sound: "cadence",
      });
      expect(keyAction(press("R"), "feedback", vocabulary)).toEqual({
        type: "hear",
        sound: "question",
      });
      expect(keyAction(press("m"), "feedback", vocabulary)).toEqual({
        type: "hear",
        sound: "given",
      });
      expect(keyAction(press("M"), "feedback", vocabulary)).toEqual({
        type: "hear",
        sound: "given",
      });
    }
  });

  // Enter and Space belong to whichever button or link has focus (Next
  // question receives focus on arrival, while links such as All levels stay
  // reachable with Tab + Enter).
  it("leaves Enter, Space, answers and Backspace alone", () => {
    expect(keyAction(press("Enter"), "feedback", DEGREES)).toBeUndefined();
    expect(keyAction(press(" "), "feedback", DEGREES)).toBeUndefined();
    expect(keyAction(press("3"), "feedback", DEGREES)).toBeUndefined();
    expect(keyAction(press("4"), "feedback", ALL_SIX_CHORDS)).toBeUndefined();
    expect(keyAction(press("Backspace"), "feedback", DEGREES)).toBeUndefined();
  });
});

describe("keyAction elsewhere", () => {
  // Before the start, Enter belongs to the focused Start button, and in the
  // summary to whichever button has focus.
  it.each(["ready", "loading", "summary"] as const)(
    "leaves every key alone in %s",
    (phase) => {
      for (const key of ["1", "Backspace", "c", "r", "Enter"]) {
        expect(keyAction(press(key), phase, DEGREES)).toBeUndefined();
      }
    },
  );
});

describe("keys that are never shortcuts", () => {
  it("ignores a key held down, so an answer is not entered twice", () => {
    expect(
      keyAction(press("3", { repeat: true }), "answering", DEGREES),
    ).toBeUndefined();
    expect(
      keyAction(press("m", { repeat: true }), "feedback", DEGREES),
    ).toBeUndefined();
  });

  // Ctrl+R and Cmd+R reload, Cmd+C copies: the browser keeps them.
  it.each([
    ["ctrlKey", "r"],
    ["metaKey", "r"],
    ["metaKey", "c"],
    ["altKey", "1"],
  ] as const)("ignores %s with %j", (modifier, key) => {
    expect(
      keyAction(press(key, { [modifier]: true }), "answering", DEGREES),
    ).toBeUndefined();
  });
});

describe("describeAnswerKeys", () => {
  it("summarises contiguous ranges with an en dash and gaps with commas", () => {
    expect(describeAnswerKeys(DEGREES)).toBe("1–7");
    expect(describeAnswerKeys(MINOR_DEGREES)).toBe("1–7");
    expect(describeAnswerKeys(ALL_SIX_CHORDS)).toBe("1–6");
    expect(describeAnswerKeys(PRIMARY_CHORDS)).toBe("1, 4, 5");
    expect(describeAnswerKeys(chordAnswers(["I", "IV", "V", "vi"]))).toBe(
      "1, 4, 5, 6",
    );
    expect(describeAnswerKeys(chordAnswers(["I", "ii", "IV", "V", "vi"]))).toBe(
      "1, 2, 4, 5, 6",
    );
    expect(describeAnswerKeys(["I"])).toBe("1");
    expect(describeAnswerKeys(["I", "V"])).toBe("1, 5");
    expect(describeAnswerKeys([])).toBe("");
  });
});
