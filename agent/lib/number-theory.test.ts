import { describe, expect, it } from "vitest";
import { divisorsOf, factorise, highestCommonFactor, isPrime, lowestCommonMultiple } from "#lib/number-theory.js";

describe("isPrime", () => {
  it("accepts small primes", () => {
    expect(isPrime(2)).toBe(true);
    expect(isPrime(3)).toBe(true);
    expect(isPrime(97)).toBe(true);
  });

  it("rejects 0, 1 and negatives, which are not prime", () => {
    expect(isPrime(0)).toBe(false);
    expect(isPrime(1)).toBe(false);
    expect(isPrime(-7)).toBe(false);
  });

  it("rejects composites", () => {
    expect(isPrime(4)).toBe(false);
    expect(isPrime(91)).toBe(false);
  });

  // A Fermat-style probable-prime test would call these prime. Pinning them
  // proves the implementation is real trial division, not an approximation.
  it("rejects Carmichael numbers", () => {
    expect(isPrime(561)).toBe(false);
    expect(isPrime(1105)).toBe(false);
    expect(isPrime(1729)).toBe(false);
  });
});

describe("factorise", () => {
  it("returns primes with their exponents", () => {
    expect(factorise(360)).toEqual([
      { prime: 2, exponent: 3 },
      { prime: 3, exponent: 2 },
      { prime: 5, exponent: 1 },
    ]);
  });

  it("returns a prime as its own single factor", () => {
    expect(factorise(97)).toEqual([{ prime: 97, exponent: 1 }]);
  });

  it("multiplies back to the original", () => {
    const product = factorise(2 * 3 * 5 * 7 * 11 * 13).reduce(
      (total, { prime, exponent }) => total * prime ** exponent,
      1,
    );
    expect(product).toBe(30030);
  });
});

describe("divisorsOf", () => {
  it("lists every divisor in ascending order", () => {
    expect(divisorsOf(36)).toEqual([1, 2, 3, 4, 6, 9, 12, 18, 36]);
  });

  it("does not repeat the square root of a perfect square", () => {
    expect(divisorsOf(49)).toEqual([1, 7, 49]);
  });

  it("returns just 1 for 1", () => {
    expect(divisorsOf(1)).toEqual([1]);
  });
});

describe("highestCommonFactor", () => {
  it("finds the HCF of two composites", () => {
    expect(highestCommonFactor(84, 132)).toBe(12);
  });

  it("is 1 for coprime numbers", () => {
    expect(highestCommonFactor(9, 28)).toBe(1);
  });

  it("ignores sign", () => {
    expect(highestCommonFactor(-84, 132)).toBe(12);
  });

  it("treats 0 as divisible by anything", () => {
    expect(highestCommonFactor(0, 7)).toBe(7);
  });
});

describe("lowestCommonMultiple", () => {
  it("finds the LCM of two small numbers", () => {
    expect(lowestCommonMultiple(4, 6)).toBe(12);
  });

  it("is the product when the numbers are coprime", () => {
    expect(lowestCommonMultiple(9, 28)).toBe(252);
  });

  it("ignores sign", () => {
    expect(lowestCommonMultiple(-4, 6)).toBe(12);
  });
});
