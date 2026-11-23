import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { PROPERTY_RUNS } from "./arbitraries.testutil";
import { createRandom, MAX_SEED } from "./random";

describe("createRandom: known answers", () => {
  // From an independent Python implementation of the same published
  // algorithms (splitmix32 seeding sfc32, 12 warm-up rounds), written with
  // explicit 32-bit masking. If these change, every generated question
  // changes: bump MELODY_GENERATOR_VERSION.
  it.each([
    [0, [548183886, 1097162541, 2219297441, 1664216021]],
    [1, [1130556604, 2591592147, 3014952990, 960850752]],
    [2, [2993179746, 3873347548, 879601944, 1653939919]],
    [42, [3825871779, 1851418855, 1383259262, 890322987]],
    [MAX_SEED, [3159156108, 3596614247, 3604501418, 761868691]],
  ])("seed %i starts %j", (seed, expected) => {
    const random = createRandom(seed);
    expect(Array.from({ length: 4 }, () => random.next())).toEqual(expected);
  });

  it("scales draws into a range the same way", () => {
    const random = createRandom(7);
    expect(Array.from({ length: 10 }, () => random.int(1, 6))).toEqual([
      6, 6, 4, 1, 1, 1, 4, 4, 4, 3,
    ]);
  });
});

describe("createRandom: seeds", () => {
  it.each([-1, MAX_SEED + 1, 1.5, Number.NaN])("rejects %d", (seed) => {
    expect(() => createRandom(seed)).toThrow(RangeError);
    expect(() => createRandom(seed)).toThrow(
      `A seed must be an integer from 0 to ${MAX_SEED}, not ${seed}`,
    );
  });

  it("gives the same stream for the same seed", () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: MAX_SEED }), (seed) => {
        const a = createRandom(seed);
        const b = createRandom(seed);
        for (let draw = 0; draw < 10; draw += 1) {
          expect(a.next()).toBe(b.next());
        }
      }),
      PROPERTY_RUNS,
    );
  });

  it("gives unrelated streams for neighbouring seeds", () => {
    // Over 1,000 pairs of neighbouring seeds, the first draws should differ in
    // about half of their 32 bits, as two unrelated numbers would.
    const bitsDiffering = (a: number, b: number): number => {
      let x = (a ^ b) >>> 0;
      let count = 0;
      while (x !== 0) {
        count += x & 1;
        x >>>= 1;
      }
      return count;
    };
    let total = 0;
    for (let seed = 0; seed < 1000; seed += 1) {
      total += bitsDiffering(
        createRandom(seed).next(),
        createRandom(seed + 1).next(),
      );
    }
    const average = total / 1000;
    expect(average).toBeGreaterThan(15);
    expect(average).toBeLessThan(17);
  });
});

describe("int", () => {
  it("stays within the range, both ends included, and reaches both ends", () => {
    const random = createRandom(3);
    const seen = new Set<number>();
    for (let draw = 0; draw < 2000; draw += 1) {
      const value = random.int(-2, 2);
      expect(value).toBeGreaterThanOrEqual(-2);
      expect(value).toBeLessThanOrEqual(2);
      seen.add(value);
    }
    expect([...seen].sort((a, b) => a - b)).toEqual([-2, -1, 0, 1, 2]);
  });

  it("is roughly uniform", () => {
    const random = createRandom(11);
    const counts = [0, 0, 0, 0, 0, 0];
    for (let draw = 0; draw < 60000; draw += 1) {
      const face = random.int(0, 5);
      counts[face] = (counts[face] ?? 0) + 1;
    }
    for (const count of counts) {
      expect(count).toBeGreaterThan(9500);
      expect(count).toBeLessThan(10500);
    }
  });

  it("returns the only value of a one-value range", () => {
    expect(createRandom(5).int(4, 4)).toBe(4);
  });

  it.each([
    [3, 2, "No integers from 3 to 2"],
    [0.5, 2, "No integers from 0.5 to 2"],
    [0, Number.POSITIVE_INFINITY, "No integers from 0 to Infinity"],
    [
      0,
      2097152,
      "A range of 2097153 integers is too large; the most is 2097152",
    ],
  ])("rejects int(%d, %d)", (min, max, message) => {
    expect(() => createRandom(1).int(min, max)).toThrow(message);
  });
});

describe("pick and weightedPick", () => {
  it("picks every item eventually", () => {
    const random = createRandom(9);
    const seen = new Set<string>();
    for (let draw = 0; draw < 200; draw += 1)
      seen.add(random.pick(["a", "b", "c"]));
    expect([...seen].sort()).toEqual(["a", "b", "c"]);
  });

  it("never picks an item whose weight is 0, and follows the weights", () => {
    const random = createRandom(13);
    const counts = { a: 0, b: 0, c: 0 };
    for (let draw = 0; draw < 21000; draw += 1) {
      counts[random.weightedPick(["a", "b", "c"] as const, [16, 0, 4])] += 1;
    }
    expect(counts.b).toBe(0);
    // 16 : 4, so about 16,800 and 4,200.
    expect(counts.a).toBeGreaterThan(16300);
    expect(counts.c).toBeGreaterThan(3700);
  });

  it("takes exactly one draw per pick, whatever the weights", () => {
    const a = createRandom(21);
    const b = createRandom(21);
    a.weightedPick(["x", "y"], [1, 1000]);
    b.next();
    expect(a.next()).toBe(b.next());
  });

  it.each([
    [["a"], [1, 2], "1 items need 1 weights, not 2"],
    [["a", "b"], [1, -1], "Weights must be whole numbers, 0 or more, not -1"],
    [["a", "b"], [1, 0.5], "Weights must be whole numbers, 0 or more, not 0.5"],
    [["a", "b"], [0, 0], "At least one weight must be above 0"],
  ])("rejects %j with weights %j", (items, weights, message) => {
    expect(() => createRandom(1).weightedPick(items, weights)).toThrow(message);
  });

  it("cannot pick from an empty list", () => {
    expect(() => createRandom(1).pick([])).toThrow(
      "Cannot pick from an empty list",
    );
  });
});

describe("shuffle", () => {
  it("returns a permutation and leaves the input alone", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: MAX_SEED }),
        fc.array(fc.integer(), { maxLength: 20 }),
        (seed, items) => {
          const copy = [...items];
          const shuffled = createRandom(seed).shuffle(items);
          expect(items).toEqual(copy);
          expect([...shuffled].sort((a, b) => a - b)).toEqual(
            [...items].sort((a, b) => a - b),
          );
        },
      ),
      PROPERTY_RUNS,
    );
  });

  it("puts every item in every place eventually", () => {
    const random = createRandom(17);
    const firsts = new Set<number>();
    for (let draw = 0; draw < 200; draw += 1) {
      firsts.add(random.shuffle([1, 2, 3, 4])[0] ?? 0);
    }
    expect([...firsts].sort()).toEqual([1, 2, 3, 4]);
  });
});
