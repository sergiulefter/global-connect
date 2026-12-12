// Component values are exact fractions, never floats. As a float, 0.6 x 20 is
// 12.000000000000002 and a mean of thirds can land a hair under a half, so
// "round half up" would depend on the order of the arithmetic. With whole
// numbers the same input always gives the same points.

/** n / d with d > 0, in lowest terms. Every component value is between 0 and 1. */
export type Fraction = { readonly n: number; readonly d: number };

const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));

export function fraction(n: number, d = 1): Fraction {
  if (!Number.isSafeInteger(n) || !Number.isSafeInteger(d) || n < 0 || d <= 0) {
    throw new RangeError(`Not a fraction of whole numbers: ${n} / ${d}`);
  }
  const divisor = gcd(n, d);
  return { n: n / divisor, d: d / divisor };
}

export const ZERO = fraction(0);
export const HALF = fraction(1, 2);
export const ONE = fraction(1);

export const equals = (a: Fraction, b: Fraction): boolean => a.n === b.n && a.d === b.d;

/** 1 - value. */
export const complement = (value: Fraction): Fraction => fraction(value.d - value.n, value.d);

export function mean(values: readonly Fraction[]): Fraction {
  if (values.length === 0) throw new RangeError("The mean of no values");
  const sum = values.reduce((a, b) => fraction(a.n * b.d + b.n * a.d, a.d * b.d));
  return fraction(sum.n, sum.d * values.length);
}

/** points = round half up (maxPoints x value), in whole numbers only. */
export function toPoints(maxPoints: number, value: Fraction): number {
  // floor(maxPoints * n / d + 1/2) = floor((2 * maxPoints * n + d) / (2 * d))
  const numerator = 2 * maxPoints * value.n + value.d;
  const denominator = 2 * value.d;
  return (numerator - (numerator % denominator)) / denominator;
}

/** The mean is used only once, for rounding. Skip reducing intermediate
 * fractions while every integer in the calculation fits exactly. */
export function meanPoints(max: number, a: Fraction, b?: Fraction, c?: Fraction): number {
  if (b === undefined) return toPoints(max, a);
  let n = a.n * b.d + b.n * a.d;
  let d = a.d * b.d;
  if (c !== undefined) {
    n = n * c.d + c.n * d;
    d *= c.d;
  }
  d *= c === undefined ? 2 : 3;
  // Values are at most 1, so d bounds n too, including before rounding.
  if (!Number.isSafeInteger((2 * max + 1) * d)) {
    return toPoints(max, mean(c === undefined ? [a, b] : [a, b, c]));
  }
  return toPoints(max, { n, d });
}
