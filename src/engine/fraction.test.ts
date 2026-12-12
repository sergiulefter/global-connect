import { describe, expect, it } from "vitest";
import { complement, equals, fraction, HALF, mean, meanPoints, ONE, toPoints, ZERO } from "./fraction";

describe("fraction", () => {
  it("is kept in lowest terms", () => {
    expect(fraction(2, 4)).toEqual({ n: 1, d: 2 });
    expect(fraction(0, 7)).toEqual({ n: 0, d: 1 });
    expect(fraction(6, 3)).toEqual({ n: 2, d: 1 });
    expect(equals(fraction(3, 6), HALF)).toBe(true);
  });

  it("refuses what is not a fraction of whole numbers", () => {
    expect(() => fraction(1, 0)).toThrow(RangeError);
    expect(() => fraction(-1, 2)).toThrow(RangeError);
    expect(() => fraction(0.5, 1)).toThrow(RangeError);
    expect(() => fraction(1, -2)).toThrow(RangeError);
  });

  it("complement is 1 - value", () => {
    expect(complement(fraction(1, 4))).toEqual(fraction(3, 4));
    expect(complement(ZERO)).toEqual(ONE);
    expect(complement(ONE)).toEqual(ZERO);
  });

  it("mean of values with different denominators", () => {
    expect(mean([fraction(3, 5)])).toEqual(fraction(3, 5));
    expect(mean([fraction(3, 5), ONE, fraction(1, 5)])).toEqual(fraction(3, 5));
    expect(mean([fraction(1, 3), fraction(1, 2)])).toEqual(fraction(5, 12));
    expect(() => mean([])).toThrow(RangeError);
  });
});

describe("toPoints: round half up", () => {
  it("gives the points of the worked examples of engine.md", () => {
    expect(toPoints(25, fraction(2, 3))).toBe(17); // 16.67
    expect(toPoints(20, fraction(3, 5))).toBe(12); // 12, not 12.000000000000002
    expect(toPoints(15, HALF)).toBe(8); // 7.5
    expect(toPoints(10, HALF)).toBe(5);
    expect(toPoints(25, fraction(3, 4))).toBe(19); // 18.75
    expect(toPoints(5, HALF)).toBe(3); // 2.5
  });

  it("rounds an exact half up and anything below it down", () => {
    expect(toPoints(5, fraction(3, 10))).toBe(2); // 1.5
    expect(toPoints(5, fraction(29, 100))).toBe(1); // 1.45
    expect(toPoints(15, fraction(1, 10))).toBe(2); // 1.5
    expect(toPoints(25, fraction(1, 3))).toBe(8); // 8.33
    expect(toPoints(25, fraction(1, 2))).toBe(13); // 12.5
  });

  it("keeps the ends of the scale", () => {
    for (const max of [25, 20, 15, 10, 5]) {
      expect(toPoints(max, ZERO)).toBe(0);
      expect(toPoints(max, ONE)).toBe(max);
    }
  });

  it("agrees with exact arithmetic for every small fraction", () => {
    for (const max of [25, 20, 15, 10, 5]) {
      for (let d = 1; d <= 60; d++) {
        for (let n = 0; n <= d; n++) {
          // Twice the product, as a whole number, tells which side of the half it is on.
          const doubled = 2 * max * n; // = 2 * exact * d
          const floor = Math.floor(doubled / (2 * d));
          const expected = doubled - floor * 2 * d >= d ? floor + 1 : floor;
          expect(toPoints(max, fraction(n, d))).toBe(expected);
        }
      }
    }
  });
});

describe("meanPoints for groups", () => {
  it("agrees with the reduced mean for one, two and three values, including half points", () => {
    const values = [ZERO, fraction(1, 3), HALF, fraction(3, 5), fraction(2, 3), ONE];
    for (const max of [5, 10, 15, 20, 25]) {
      for (const a of values) {
        expect(meanPoints(max, a)).toBe(toPoints(max, a));
        for (const b of values) {
          expect(meanPoints(max, a, b)).toBe(toPoints(max, mean([a, b])));
          for (const c of values) {
            expect(meanPoints(max, a, b, c)).toBe(toPoints(max, mean([a, b, c])));
          }
        }
      }
    }
  });

  it("reduces intermediate sums when the denominator product would lose precision", () => {
    const a = fraction(123457, 1000000);
    expect(meanPoints(25, a, a, a)).toBe(toPoints(25, a));
  });
});
