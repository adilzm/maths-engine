import { describe, expect, it } from "vitest";
import { MathInputError } from "#lib/safe-math.js";
import { runMatrixOperation } from "#lib/linear-algebra.js";

const run = (operation: Parameters<typeof runMatrixOperation>[0]["operation"], a: number[][], b?: number[][], vector?: number[]) =>
  runMatrixOperation({ a, b, operation, vector });

describe("determinant", () => {
  it("computes a 2x2 determinant", () => {
    expect(run("determinant", [[2, 1], [1, 2]]).value).toBe(3);
  });

  it("computes a 3x3 determinant", () => {
    expect(run("determinant", [[1, 2, 3], [4, 5, 6], [7, 8, 10]]).value).toBe(-3);
  });

  it("is zero for a singular matrix", () => {
    expect(run("determinant", [[1, 2], [2, 4]]).value).toBe(0);
  });

  it("rejects a non-square matrix", () => {
    expect(() => run("determinant", [[1, 2, 3], [4, 5, 6]])).toThrow(/square/i);
  });
});

describe("inverse", () => {
  it("inverts a 2x2 matrix", () => {
    expect(run("inverse", [[4, 7], [2, 6]]).matrix).toEqual([[0.6, -0.7], [-0.2, 0.4]]);
  });

  it("refuses a singular matrix rather than returning nonsense", () => {
    expect(() => run("inverse", [[1, 2], [2, 4]])).toThrow(/singular|determinant is zero/i);
  });
});

describe("eigenvalues", () => {
  it("finds eigenvalues of a symmetric matrix", () => {
    const { values } = run("eigenvalues", [[2, 1], [1, 2]]);
    expect(values).toEqual([1, 3]);
  });

  it("finds eigenvalues of a non-symmetric matrix", () => {
    const { values } = run("eigenvalues", [[1, 2], [3, 4]]);
    expect(values?.[0]).toBeCloseTo(-0.3722813, 5);
    expect(values?.[1]).toBeCloseTo(5.3722813, 5);
  });

  it("handles a 3x3 matrix", () => {
    const { values } = run("eigenvalues", [[4, 1, 0], [1, 3, 1], [0, 1, 2]]);
    expect(values).toHaveLength(3);
    expect(values?.[1]).toBeCloseTo(3, 6);
  });

  // These come from a numerical routine, so the agent must not present them as
  // exact. The tool says so itself rather than relying on the prompt.
  it("labels the result as numerical", () => {
    expect(run("eigenvalues", [[2, 1], [1, 2]]).note).toMatch(/approximat|numerical/i);
  });
});

describe("multiply", () => {
  it("multiplies two matrices", () => {
    expect(run("multiply", [[1, 2], [3, 4]], [[5, 6], [7, 8]]).matrix).toEqual([[19, 22], [43, 50]]);
  });

  it("requires the second matrix", () => {
    expect(() => run("multiply", [[1, 2], [3, 4]])).toThrow(/second matrix|'b'/i);
  });

  it("rejects mismatched dimensions", () => {
    expect(() => run("multiply", [[1, 2], [3, 4]], [[1, 2, 3]])).toThrow();
  });
});

describe("transpose", () => {
  it("transposes a rectangular matrix", () => {
    expect(run("transpose", [[1, 2, 3], [4, 5, 6]]).matrix).toEqual([[1, 4], [2, 5], [3, 6]]);
  });
});

describe("solve", () => {
  it("solves a linear system", () => {
    expect(run("solve", [[2, 1], [1, 3]], undefined, [5, 10]).vector).toEqual([1, 3]);
  });

  it("requires a right-hand side", () => {
    expect(() => run("solve", [[2, 1], [1, 3]])).toThrow(/vector/i);
  });

  it("refuses a singular system", () => {
    expect(() => run("solve", [[1, 2], [2, 4]], undefined, [1, 2])).toThrow();
  });
});

describe("input limits", () => {
  it("rejects an empty matrix", () => {
    expect(() => run("determinant", [])).toThrow(MathInputError);
  });

  it("rejects ragged rows", () => {
    expect(() => run("determinant", [[1, 2], [3]])).toThrow(/same length|rectangular/i);
  });

  it("rejects a matrix beyond the size cap", () => {
    const big = Array.from({ length: 11 }, () => Array.from({ length: 11 }, () => 1));
    expect(() => run("determinant", big)).toThrow(/10/);
  });

  it("rejects non-finite entries", () => {
    expect(() => run("determinant", [[1, Number.POSITIVE_INFINITY], [2, 3]])).toThrow(/finite/i);
  });
});
