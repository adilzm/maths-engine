import { describe, expect, it } from "vitest";
import { evaluateExpression, toFiniteNumber } from "#lib/safe-math.js";
import { runSymbolic, SYMBOLIC_OPERATIONS } from "#lib/symbolic-engine.js";

/**
 * Symbolic results are correct up to arrangement — nerdamer may return
 * `2*sin(x)*x + cos(x)*x^2` where a textbook writes `x^2*cos(x) + 2*x*sin(x)`.
 * Asserting on the exact string would be asserting on the library's formatter,
 * which is an implementation detail. Instead, check the result is numerically
 * equivalent to the expected expression at several sample points.
 */
function expectEquivalent(actual: string, expected: string, xs = [-1.7, -0.3, 0.5, 1.2, 2.9]) {
  for (const x of xs) {
    const left = toFiniteNumber(evaluateExpression(actual, { x }));
    const right = toFiniteNumber(evaluateExpression(expected, { x }));
    expect(left).toBeCloseTo(right, 8);
  }
}

describe("differentiate", () => {
  it("applies the product rule", () => {
    const { result } = runSymbolic({ operation: "differentiate", expression: "x^2*sin(x)" });
    expectEquivalent(result, "2*x*sin(x) + x^2*cos(x)");
  });

  it("differentiates a polynomial", () => {
    const { result } = runSymbolic({ operation: "differentiate", expression: "3*x^3 - 5*x + 2" });
    expectEquivalent(result, "9*x^2 - 5");
  });

  it("differentiates with respect to a named variable", () => {
    const { result } = runSymbolic({
      operation: "differentiate",
      expression: "t^3",
      variable: "t",
    });
    expect(result.replace(/\s/g, "")).toContain("t^2");
  });
});

describe("integrate", () => {
  it("integrates a standard form", () => {
    const { result } = runSymbolic({ operation: "integrate", expression: "1/(1+x^2)" });
    expectEquivalent(result, "atan(x)");
  });

  it("integrates a polynomial", () => {
    const { result } = runSymbolic({ operation: "integrate", expression: "x^2" });
    expectEquivalent(result, "x^3/3");
  });

  it("round-trips against differentiate", () => {
    const integrated = runSymbolic({ operation: "integrate", expression: "cos(x)" }).result;
    const back = runSymbolic({ operation: "differentiate", expression: integrated }).result;
    expectEquivalent(back, "cos(x)");
  });
});

describe("algebra", () => {
  it("factors a difference of two squares", () => {
    const { result } = runSymbolic({ operation: "factor", expression: "x^2-4" });
    expectEquivalent(result, "x^2 - 4");
    expect(result).toContain("(");
  });

  it("expands a binomial cube", () => {
    const { result } = runSymbolic({ operation: "expand", expression: "(x+1)^3" });
    expectEquivalent(result, "x^3 + 3*x^2 + 3*x + 1");
  });

  it("cancels a removable factor when simplifying", () => {
    const { result } = runSymbolic({ operation: "simplify", expression: "(x^2-1)/(x-1)" });
    expectEquivalent(result, "x + 1");
  });
});

describe("solve", () => {
  it("returns every root of a quadratic", () => {
    const { result } = runSymbolic({ operation: "solve", expression: "x^2 - 4 = 0" });
    expect(result).toContain("2");
    expect(result).toContain("-2");
  });

  it("solves a linear equation", () => {
    const { result } = runSymbolic({ operation: "solve", expression: "2*x + 6 = 0" });
    expect(result).toContain("-3");
  });

  it("names the variable it solved for", () => {
    const { result } = runSymbolic({ operation: "solve", expression: "y^2 - 9 = 0", variable: "y" });
    expect(result).toContain("y =");
  });
});

describe("limit", () => {
  it("evaluates a limit at a finite point", () => {
    const outcome = runSymbolic({ operation: "limit", expression: "sin(x)/x", point: "0" });
    expect(outcome.result).toBe("1");
    expect(outcome.unevaluated).toBe(false);
  });

  it("requires a point", () => {
    expect(() => runSymbolic({ operation: "limit", expression: "sin(x)/x" })).toThrow(/point/i);
  });

  // The honesty mechanism: nerdamer cannot resolve this, and the caller must be
  // told so rather than handed an expression that looks like an answer.
  it("flags an unresolved limit instead of returning it as a result", () => {
    const outcome = runSymbolic({
      operation: "limit",
      expression: "(1+1/x)^x",
      point: "Infinity",
    });
    expect(outcome.unevaluated).toBe(true);
    expect(outcome.note).toMatch(/unevaluated/i);
  });
});

describe("every operation", () => {
  it("returns LaTeX alongside the plain result", () => {
    const { latex } = runSymbolic({ operation: "differentiate", expression: "x^3" });
    expect(latex.length).toBeGreaterThan(0);
    expect(latex).toContain("x");
  });

  it("echoes the operation and input back", () => {
    const outcome = runSymbolic({ operation: "expand", expression: "(x+2)^2" });
    expect(outcome.operation).toBe("expand");
    expect(outcome.input).toBe("(x+2)^2");
  });

  it("rejects an empty expression", () => {
    expect(() => runSymbolic({ operation: "simplify", expression: "  " })).toThrow(/empty/i);
  });

  it("rejects an over-length expression", () => {
    const tooLong = "x + ".repeat(100) + "x";
    expect(() => runSymbolic({ operation: "simplify", expression: tooLong })).toThrow(/limit is 300/i);
  });

  it("exposes exactly the operations the tool advertises", () => {
    expect([...SYMBOLIC_OPERATIONS]).toEqual([
      "simplify",
      "expand",
      "factor",
      "solve",
      "differentiate",
      "integrate",
      "limit",
      "taylor",
    ]);
  });

  // nerdamer's own series function returns unparsed, so `taylor` is built here
  // from repeated differentiation. `series` remains absent.
  it("does not advertise a general series operation", () => {
    expect(SYMBOLIC_OPERATIONS).not.toContain("series");
  });
});

describe("input that must not reach the parser as syntax", () => {
  // Regression: `point` used to be interpolated into a built expression string,
  // so it could carry extra top-level arguments and calls alongside the value.
  it("rejects a limit point carrying an injected call", () => {
    expect(() =>
      runSymbolic({ operation: "limit", expression: "x", point: "0), diff(x^3, x" }),
    ).toThrow(/not a valid limit point/i);
  });

  it("rejects a non-numeric limit point", () => {
    expect(() => runSymbolic({ operation: "limit", expression: "x", point: "x^2" })).toThrow(
      /not a valid limit point/i,
    );
  });

  it("still accepts numbers and infinities as points", () => {
    expect(runSymbolic({ operation: "limit", expression: "sin(x)/x", point: "0" }).result).toBe("1");
    expect(() =>
      runSymbolic({ operation: "limit", expression: "1/x", point: "Infinity" }),
    ).not.toThrow();
    expect(() =>
      runSymbolic({ operation: "limit", expression: "1/x", point: "-2.5" }),
    ).not.toThrow();
  });

  // Regression: these are cheap to write and unbounded in cost, so the length
  // cap does not constrain them.
  it("rejects constructs whose cost is set by a bound inside the expression", () => {
    expect(() => runSymbolic({ operation: "expand", expression: "sum(x,x,1,200)" })).toThrow(
      /does not support 'sum'/i,
    );
    expect(() => runSymbolic({ operation: "simplify", expression: "product(x,x,1,50)" })).toThrow(
      /does not support 'product'/i,
    );
    expect(() => runSymbolic({ operation: "simplify", expression: "defint(x,0,1)" })).toThrow(
      /does not support 'defint'/i,
    );
  });
});

describe("taylor", () => {
  // Previously absent: nerdamer has no series function, so this is built from
  // repeated differentiation. The point of these tests is that the coefficients
  // are right, not that the string matches a particular arrangement.
  it("expands e^x about 0", () => {
    const { result } = runSymbolic({
      operation: "taylor",
      expression: "e^x",
      point: "0",
      order: 4,
    });
    // 1 + x + x^2/2 + x^3/6 + x^4/24
    expectEquivalent(result, "1 + x + x^2/2 + x^3/6 + x^4/24", [-0.4, 0.2, 0.5]);
  });

  it("expands cos about 0, with no odd-power terms", () => {
    const { result } = runSymbolic({
      operation: "taylor",
      expression: "cos(x)",
      point: "0",
      order: 4,
    });
    expectEquivalent(result, "1 - x^2/2 + x^4/24", [-0.5, 0.3, 0.8]);
  });

  it("expands about a non-zero point", () => {
    const { result } = runSymbolic({
      operation: "taylor",
      expression: "x^3",
      point: "1",
      order: 3,
    });
    // A cubic's third-order expansion about any point is exact.
    expectEquivalent(result, "x^3", [0.5, 1.2, 2]);
  });

  it("requires a point to expand about", () => {
    expect(() => runSymbolic({ operation: "taylor", expression: "e^x", order: 3 })).toThrow(
      /point/i,
    );
  });

  it("rejects an order beyond the supported range", () => {
    expect(() =>
      runSymbolic({ operation: "taylor", expression: "e^x", point: "0", order: 20 }),
    ).toThrow(/order/i);
  });

  it("refuses a function undefined at the expansion point", () => {
    expect(() =>
      runSymbolic({ operation: "taylor", expression: "log(x)", point: "0", order: 3 }),
    ).toThrow();
  });

  it("is now advertised, unlike before", () => {
    expect(SYMBOLIC_OPERATIONS).toContain("taylor");
  });
});
