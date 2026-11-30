import { describe, expect, it } from "vitest";
import { degreeAnswers } from "@/exercises";
import { type KeyPress, keyAction } from "./keyboard";

const DEGREES = degreeAnswers("major");
const MINOR_DEGREES = degreeAnswers("minor");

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

  it("ignores a number key when its degree is not in the vocabulary", () => {
    expect(
      keyAction(press("2"), "answering", ["1", "b3", "5"]),
    ).toBeUndefined();
    expect(keyAction(press("3"), "answering", ["1", "b3", "5"])).toEqual({
      type: "enter",
      answer: "b3",
    });
  });

  it.each(["0", "8", "9", "!", "Enter", "Delete", " ", "a", "Escape"])(
    "leaves %j alone",
    (key) => {
      expect(keyAction(press(key), "answering", DEGREES)).toBeUndefined();
    },
  );
});

describe("keyAction in feedback", () => {
  it("maps C, R and M to hearing again", () => {
    expect(keyAction(press("c"), "feedback", DEGREES)).toEqual({
      type: "hear",
      sound: "cadence",
    });
    expect(keyAction(press("R"), "feedback", DEGREES)).toEqual({
      type: "hear",
      sound: "question",
    });
    expect(keyAction(press("m"), "feedback", DEGREES)).toEqual({
      type: "hear",
      sound: "given",
    });
    expect(keyAction(press("M"), "feedback", DEGREES)).toEqual({
      type: "hear",
      sound: "given",
    });
  });

  // Enter and Space belong to whichever button or link has focus (Next
  // question receives focus on arrival, while links such as All levels stay
  // reachable with Tab + Enter).
  it("leaves Enter, Space, answers and Backspace alone", () => {
    expect(keyAction(press("Enter"), "feedback", DEGREES)).toBeUndefined();
    expect(keyAction(press(" "), "feedback", DEGREES)).toBeUndefined();
    expect(keyAction(press("3"), "feedback", DEGREES)).toBeUndefined();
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
