import { describe, expect, it } from "vitest";
import { definiteIntegral } from "#lib/definite-integral.js";

const run = (expression: string, lower: number, upper: number) =>
  definiteIntegral({ expression, lower, upper });

describe("known integrals", () => {
  it("integrates sin from 0 to pi", () => {
    expect(run("sin(x)", 0, Math.PI).value).toBeCloseTo(2, 6);
  });

  it("integrates x^2 from 0 to 1", () => {
    expect(run("x^2", 0, 1).value).toBeCloseTo(1 / 3, 8);
  });

  it("integrates 1/x from 1 to e", () => {
    expect(run("1/x", 1, Math.E).value).toBeCloseTo(1, 6);
  });

  it("integrates a Gaussian over a finite range", () => {
    // erf(1) * sqrt(pi)/2 for e^(-x^2) from 0 to 1
    expect(run("e^(-x^2)", 0, 1).value).toBeCloseTo(0.7468241328, 6);
  });
});

describe("orientation and degenerate ranges", () => {
  it("negates when the bounds are reversed", () => {
    expect(run("x^2", 1, 0).value).toBeCloseTo(-1 / 3, 8);
  });

  it("is zero over a zero-width range", () => {
    expect(run("x^2", 2, 2).value).toBe(0);
  });
});

describe("refuses what it cannot compute honestly", () => {
  // Simpson's rule returns Infinity here rather than the true value of 2.
  // Reporting that as a number would be worse than refusing.
  it("refuses an integrand singular at a bound", () => {
    expect(() => run("1/sqrt(x)", 0, 1)).toThrow(/could not|singular|undefined/i);
  });

  it("refuses a pole inside the range", () => {
    expect(() => run("1/x", -1, 1)).toThrow(/could not|singular|undefined/i);
  });

  it("rejects non-finite bounds", () => {
    expect(() => run("x^2", 0, Number.POSITIVE_INFINITY)).toThrow(/finite/i);
  });

  it("rejects a malformed expression", () => {
    expect(() => run("x +", 0, 1)).toThrow();
  });
});

describe("reported alongside the value", () => {
  it("says the result is numerical", () => {
    expect(run("sin(x)", 0, Math.PI).note).toMatch(/numerical|approximat/i);
  });

  it("echoes the integrand and bounds", () => {
    const result = run("x^2", 0, 1);
    expect(result.expression).toBe("x^2");
    expect(result.lower).toBe(0);
    expect(result.upper).toBe(1);
  });
});
