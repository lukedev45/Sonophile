import { describe, expect, it } from "vitest";
import { assertNever } from "./assert-never";

type Shape =
  { kind: "circle"; radius: number } | { kind: "square"; side: number };

function area(shape: Shape): number {
  switch (shape.kind) {
    case "circle":
      return Math.PI * shape.radius ** 2;
    case "square":
      return shape.side ** 2;
    default:
      return assertNever(shape);
  }
}

describe("assertNever", () => {
  it("lets an exhaustive switch handle every member of the union", () => {
    expect(area({ kind: "circle", radius: 1 })).toBeCloseTo(Math.PI);
    expect(area({ kind: "square", side: 3 })).toBe(9);
  });

  it("throws, naming the value, when data outside the union reaches it at runtime", () => {
    const unexpected = { kind: "triangle" } as unknown as Shape;
    expect(() => area(unexpected)).toThrow(
      'Unhandled value: {"kind":"triangle"}',
    );
  });

  it("still describes values that JSON.stringify cannot", () => {
    expect(() => assertNever(undefined as never)).toThrow(
      "Unhandled value: undefined",
    );
    // BigInt() rather than a 10n literal: the tsconfig target (ES2017) predates BigInt literals.
    expect(() => assertNever(BigInt(10) as never)).toThrow(
      "Unhandled value: 10",
    );
  });

  it("rejects, at compile time, any value not narrowed to never", () => {
    // @ts-expect-error: a string is not never. `pnpm typecheck` fails if this ever compiles.
    expect(() => assertNever("circle")).toThrow('Unhandled value: "circle"');
  });
});
