import { describe, expect, it } from "vitest";
import { sampleFunction } from "#lib/sample-function.js";

const plot = (expression: string, xMin: number, xMax: number, samples = 400) =>
  sampleFunction({ expression, xMin, xMax, samples });

/** Is some reported feature within tolerance of the value we expect? */
const near = (values: readonly number[], expected: number, tolerance = 0.05) =>
  values.some((value) => Math.abs(value - expected) <= tolerance);

describe("a well-behaved polynomial", () => {
  const result = plot("x^2 - 4", -5, 5);

  it("samples the whole requested range, inclusive of both endpoints", () => {
    expect(result.points).toHaveLength(400);
    expect(result.points[0]?.x).toBe(-5);
    expect(result.points.at(-1)?.x).toBe(5);
  });

  it("is defined everywhere", () => {
    expect(result.undefinedCount).toBe(0);
    expect(result.definedCount).toBe(400);
  });

  it("finds both roots", () => {
    expect(result.roots).toHaveLength(2);
    expect(near(result.roots, -2)).toBe(true);
    expect(near(result.roots, 2)).toBe(true);
  });

  it("reports no discontinuities", () => {
    expect(result.discontinuities).toEqual([]);
  });

  it("reports the observed y-range", () => {
    expect(result.yMax).toBeCloseTo(21, 0);
    expect(result.yMin).toBeLessThanOrEqual(-3.9);
  });
});

describe("an asymptotic function", () => {
  const result = plot("tan(x)", -4, 4);

  // The distinction that matters: tan(x) flips sign at its asymptotes, so a
  // naive sign-change check would report roots that do not exist there.
  it("reports the asymptotes as discontinuities", () => {
    expect(near(result.discontinuities, -Math.PI / 2, 0.1)).toBe(true);
    expect(near(result.discontinuities, Math.PI / 2, 0.1)).toBe(true);
  });

  it("does not report a root at an asymptote", () => {
    expect(near(result.roots, Math.PI / 2, 0.1)).toBe(false);
    expect(near(result.roots, -Math.PI / 2, 0.1)).toBe(false);
  });

  it("still finds the genuine roots", () => {
    expect(near(result.roots, 0)).toBe(true);
    expect(near(result.roots, Math.PI, 0.1)).toBe(true);
    expect(near(result.roots, -Math.PI, 0.1)).toBe(true);
  });
});

describe("a function with a pole", () => {
  const result = plot("1/x", -3, 3, 301);

  it("reports a discontinuity at the pole", () => {
    expect(near(result.discontinuities, 0, 0.05)).toBe(true);
  });

  it("reports no roots, because 1/x never crosses zero", () => {
    expect(result.roots).toEqual([]);
  });

  it("marks the undefined sample rather than omitting it", () => {
    expect(result.undefinedCount).toBeGreaterThan(0);
    expect(result.points.some((point) => point.y === null)).toBe(true);
  });
});

describe("a partially undefined function", () => {
  const result = plot("log(x)", -2, 2, 100);

  it("leaves the undefined half as nulls and keeps the defined half", () => {
    expect(result.undefinedCount).toBeGreaterThan(0);
    expect(result.definedCount).toBeGreaterThan(0);
    expect(result.undefinedCount + result.definedCount).toBe(100);
  });

  it("reports the boundary between defined and undefined as a discontinuity", () => {
    expect(result.discontinuities.length).toBeGreaterThan(0);
  });
});

describe("rejected input", () => {
  it("rejects a reversed range", () => {
    expect(() => plot("x", 5, 1)).toThrow(/xMin must be less than xMax/i);
  });

  it("rejects an equal range", () => {
    expect(() => plot("x", 1, 1)).toThrow(/xMin must be less than xMax/i);
  });

  it("rejects a malformed expression rather than returning an empty graph", () => {
    expect(() => plot("x +", -1, 1)).toThrow();
  });

  it("rejects a function undefined across the whole range", () => {
    expect(() => plot("sqrt(x - 100)", -1, 1)).toThrow(/undefined everywhere/i);
  });
});

describe("reported features are usable by the model", () => {
  it("deduplicates near-identical roots from adjacent samples", () => {
    const result = plot("x^2", -1, 1, 401);
    // A double root at the origin must not be reported twice.
    expect(result.roots.length).toBeLessThanOrEqual(1);
  });

  it("returns roots in ascending order", () => {
    const result = plot("(x + 3) * (x - 1) * (x - 4)", -5, 5);
    expect([...result.roots]).toEqual([...result.roots].sort((a, b) => a - b));
  });
});

describe("a function that errors at one endpoint", () => {
  // Regression: the pre-sampling probe used to run only at xMin, so a single
  // endpoint value error rejected a function that is plottable everywhere else.
  it("still plots when the left endpoint throws", () => {
    const result = plot("x!", -2, 5, 50);
    expect(result.definedCount).toBeGreaterThan(0);
    expect(result.undefinedCount).toBeGreaterThan(0);
  });

  it("still rejects an expression that is malformed rather than merely undefined", () => {
    expect(() => plot("x +", -2, 5, 50)).toThrow();
  });
});
