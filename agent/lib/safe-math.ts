import { all, create } from "mathjs";

/**
 * A math.js instance hardened for untrusted input, following
 * https://mathjs.org/docs/expressions/security.html
 *
 * `evaluate` is captured *before* the overrides land, so this module can still
 * evaluate while the expression language itself loses every escape hatch:
 * nothing reachable from a parsed expression can import code, mint units, or
 * re-enter the parser.
 */
const math = create(all);

const limitedEvaluate = math.evaluate;

const disabled = (name: string) => () => {
  throw new Error(`Function ${name} is disabled`);
};

math.import(
  {
    // No functional cost — pure attack surface.
    import: disabled("import"),
    createUnit: disabled("createUnit"),
    reviver: disabled("reviver"),
    // Reachable-from-expression re-entry into the parser.
    evaluate: disabled("evaluate"),
    parse: disabled("parse"),
    // Symbolic work is nerdamer's job, not this evaluator's.
    simplify: disabled("simplify"),
    derivative: disabled("derivative"),
    resolve: disabled("resolve"),
  },
  { override: true },
);

/** Expressions longer than this are rejected before parsing. */
const MAX_EXPRESSION_LENGTH = 500;

export class MathInputError extends Error {}

function assertAcceptable(expression: string): void {
  const trimmed = expression.trim();

  if (trimmed.length === 0) {
    throw new MathInputError("The expression is empty.");
  }

  if (trimmed.length > MAX_EXPRESSION_LENGTH) {
    throw new MathInputError(
      `The expression is ${trimmed.length} characters; the limit is ${MAX_EXPRESSION_LENGTH}.`,
    );
  }

  // Assignment and block syntax let one call define state or chain statements.
  // A calculator only ever needs a single expression.
  if (/;/.test(trimmed)) {
    throw new MathInputError("Only a single expression is allowed (no ';').");
  }
}

/**
 * Evaluate a numeric expression. Scope is a fresh empty object per call, so no
 * state survives between evaluations.
 */
export function evaluateExpression(expression: string, scope: Record<string, number> = {}): unknown {
  assertAcceptable(expression);
  return limitedEvaluate(expression, { ...scope });
}

/**
 * Coerce a math.js result to a finite JS number, or explain why it isn't one.
 * Complex numbers, matrices and units are all legitimate math.js results that
 * this tool deliberately does not return.
 */
export function toFiniteNumber(value: unknown): number {
  if (typeof value === "boolean") {
    throw new MathInputError("That expression evaluated to a true/false value, not a number.");
  }

  if (typeof value !== "number") {
    const described = math.typeOf(value);
    throw new MathInputError(
      `That expression evaluated to a ${described}, not a single number. ` +
        "This tool returns real numbers only.",
    );
  }

  if (Number.isNaN(value)) {
    throw new MathInputError("The result is undefined (NaN).");
  }

  if (!Number.isFinite(value)) {
    throw new MathInputError("The result is infinite.");
  }

  return value;
}

/** Format for display without pretending to more precision than there is. */
export function formatNumber(value: number): string {
  return math.format(value, { precision: 14 });
}
