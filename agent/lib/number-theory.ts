/**
 * Integer routines, written out rather than pulled from a library so the bounds
 * and behaviour are explicit and a student can read why a number is prime.
 *
 * Every function here is total for bounded integer input: callers enforce the
 * bound with `assertBounded`, and the operations that have no meaningful answer
 * (the divisors of 0, the factorisation of 1) are rejected at the tool boundary
 * rather than fudged here.
 */

/** Above this, trial division stops being fast enough to run inline. */
export const MAX_MAGNITUDE = 2 ** 42;

export type PrimePower = { readonly prime: number; readonly exponent: number };

export function assertBounded(name: string, value: number): void {
  if (!Number.isSafeInteger(value)) {
    throw new Error(`${name} must be an integer.`);
  }
  if (Math.abs(value) > MAX_MAGNITUDE) {
    throw new Error(`${name} is too large for this tool (limit ${MAX_MAGNITUDE}).`);
  }
}

/**
 * Deterministic trial division by 2, 3, then 6k±1. Not a probabilistic test:
 * Carmichael numbers must come back composite.
 */
export function isPrime(n: number): boolean {
  if (n < 2) return false;
  if (n % 2 === 0) return n === 2;
  if (n % 3 === 0) return n === 3;
  for (let factor = 5; factor * factor <= n; factor += 6) {
    if (n % factor === 0 || n % (factor + 2) === 0) return false;
  }
  return true;
}

/** Prime factorisation as ascending prime powers. Sign is ignored. */
export function factorise(n: number): PrimePower[] {
  const factors: PrimePower[] = [];
  let remaining = Math.abs(n);

  for (let divisor = 2; divisor * divisor <= remaining; divisor += divisor === 2 ? 1 : 2) {
    let exponent = 0;
    while (remaining % divisor === 0) {
      remaining /= divisor;
      exponent += 1;
    }
    if (exponent > 0) factors.push({ prime: divisor, exponent });
  }

  // Whatever survives the loop is a prime larger than sqrt(n).
  if (remaining > 1) factors.push({ prime: remaining, exponent: 1 });

  return factors;
}

/** Every divisor in ascending order. Sign is ignored. */
export function divisorsOf(n: number): number[] {
  const magnitude = Math.abs(n);
  const found: number[] = [];

  for (let candidate = 1; candidate * candidate <= magnitude; candidate += 1) {
    if (magnitude % candidate === 0) {
      found.push(candidate);
      const pair = magnitude / candidate;
      // Guard against pushing the square root of a perfect square twice.
      if (pair !== candidate) found.push(pair);
    }
  }

  return found.sort((a, b) => a - b);
}

/** Euclid's algorithm. Sign is ignored; hcf(0, n) is n. */
export function highestCommonFactor(a: number, b: number): number {
  let [x, y] = [Math.abs(a), Math.abs(b)];
  while (y !== 0) [x, y] = [y, x % y];
  return x;
}

/**
 * Divide before multiplying so the intermediate value stays small — the naive
 * `abs(a * b) / hcf` overflows safe-integer range for inputs this tool accepts.
 */
export function lowestCommonMultiple(a: number, b: number): number {
  const divisor = highestCommonFactor(a, b);
  if (divisor === 0) {
    throw new Error("The lowest common multiple of 0 and 0 is undefined.");
  }
  return Math.abs((a / divisor) * b);
}
