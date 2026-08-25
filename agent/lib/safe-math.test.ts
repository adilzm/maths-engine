import { describe, expect, it } from "vitest";
import {
  evaluateExpression,
  formatNumber,
  MathInputError,
  toFiniteNumber,
} from "#lib/safe-math.js";

/** What the calculate tool does end to end, so tests read like tool calls. */
const calculate = (expression: string) => toFiniteNumber(evaluateExpression(expression));

describe("numeric evaluation", () => {
  it("evaluates arithmetic", () => {
    expect(calculate("2 + 2")).toBe(4);
    expect(calculate("7 * 6")).toBe(42);
    expect(calculate("(3 + 4) * 2")).toBe(14);
  });

  it("respects operator precedence", () => {
    expect(calculate("2 + 3 * 4")).toBe(14);
  });

  it("evaluates powers and roots", () => {
    expect(calculate("2^10")).toBe(1024);
    expect(calculate("sqrt(144)")).toBe(12);
    expect(calculate("nthRoot(27, 3)")).toBeCloseTo(3, 10);
  });

  it("evaluates trigonometry in radians", () => {
    expect(calculate("sin(pi / 6)")).toBeCloseTo(0.5, 12);
    expect(calculate("cos(0)")).toBe(1);
  });

  it("evaluates logarithms", () => {
    expect(calculate("log(e)")).toBeCloseTo(1, 12);
    expect(calculate("log10(1000)")).toBeCloseTo(3, 12);
  });

  it("evaluates factorials", () => {
    expect(calculate("5!")).toBe(120);
  });

  it("knows pi and e by name", () => {
    expect(calculate("pi")).toBeCloseTo(Math.PI, 12);
    expect(calculate("e")).toBeCloseTo(Math.E, 12);
  });

  it("substitutes a supplied scope value", () => {
    expect(toFiniteNumber(evaluateExpression("x^2", { x: 5 }))).toBe(25);
  });

  it("does not leak scope between calls", () => {
    toFiniteNumber(evaluateExpression("x + 1", { x: 1 }));
    expect(() => calculate("x + 1")).toThrow();
  });
});

describe("results that are not a single real number", () => {
  it("refuses infinities rather than reporting one", () => {
    expect(() => calculate("1 / 0")).toThrow(/infinite/i);
  });

  it("refuses NaN", () => {
    expect(() => calculate("0 / 0")).toThrow(/undefined|NaN/i);
  });

  it("refuses a matrix, naming what came back", () => {
    expect(() => calculate("[1, 2] + [3, 4]")).toThrow(/matrix/i);
  });

  it("refuses a boolean", () => {
    expect(() => calculate("2 > 1")).toThrow(/true\/false/i);
  });

  it("refuses a complex result", () => {
    expect(() => calculate("sqrt(-1)")).toThrow(MathInputError);
  });

  it("refuses a unit", () => {
    expect(() => calculate("5 cm")).toThrow(MathInputError);
  });
});

describe("hardening", () => {
  // Each of these is a documented math.js escape hatch. They must fail closed,
  // and the assertion is that the call throws — never that it returns something
  // harmless-looking.
  it("disables import", () => {
    expect(() => evaluateExpression("import({ evil: 1 })")).toThrow(/disabled/i);
  });

  it("disables createUnit", () => {
    expect(() => evaluateExpression('createUnit("evil")')).toThrow(/disabled/i);
  });

  it("disables re-entering the parser via evaluate", () => {
    expect(() => evaluateExpression('evaluate("2 + 2")')).toThrow(/disabled/i);
  });

  it("disables parse", () => {
    expect(() => evaluateExpression('parse("2 + 2")')).toThrow(/disabled/i);
  });

  it("disables simplify and derivative, which belong to the symbolic engine", () => {
    expect(() => evaluateExpression('simplify("x + x")')).toThrow(/disabled/i);
    expect(() => evaluateExpression('derivative("x^2", "x")')).toThrow(/disabled/i);
  });

  it("gives no route to the Function constructor", () => {
    expect(() => evaluateExpression('cos.constructor("return 1 + 1")()')).toThrow();
    expect(() => evaluateExpression('config.constructor("return 1")()')).toThrow();
  });

  it("rejects statement chaining, so one call cannot assign state", () => {
    expect(() => evaluateExpression("a = 5; a")).toThrow(/single expression/i);
  });

  it("rejects an empty expression", () => {
    expect(() => evaluateExpression("   ")).toThrow(/empty/i);
  });

  it("rejects an over-length expression before parsing it", () => {
    const tooLong = `1 + ${"1 + ".repeat(200)}1`;
    expect(tooLong.length).toBeGreaterThan(500);
    expect(() => evaluateExpression(tooLong)).toThrow(/limit is 500/i);
  });

  it("reports a malformed expression with a reason", () => {
    expect(() => evaluateExpression("2 +")).toThrow();
  });
});

describe("formatNumber", () => {
  it("renders integers without a decimal point", () => {
    expect(formatNumber(4)).toBe("4");
  });

  it("does not claim more precision than a double holds", () => {
    expect(formatNumber(1 / 3)).toBe("0.33333333333333");
  });
});
