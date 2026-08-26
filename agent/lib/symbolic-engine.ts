import nerdamerDefault from "nerdamer-prime";
import { MathInputError } from "#lib/safe-math.js";

/** What we actually use from nerdamer, typed loosely where its own types are incomplete. */
type NerdamerExpr = {
  toString(): string;
  toTeX(): string;
  simplify(): NerdamerExpr;
  sub(variable: string, value: string): NerdamerExpr;
};
type NerdamerApi = ((expression: string) => NerdamerExpr) & {
  diff(expression: string, variable: string): NerdamerExpr;
  integrate(expression: string, variable: string): NerdamerExpr;
  solveEquations(equation: string, variable: string): unknown;
  factor(expression: string): NerdamerExpr;
  expand(expression: string): NerdamerExpr;
  limit(expression: string, variable: string, point: string): NerdamerExpr;
};

const nerdamer = nerdamerDefault as unknown as NerdamerApi;

/**
 * nerdamer-prime's ESM entry point bundles the Algebra, Calculus, Solve and
 * Extra add-ons, so `integrate`, `limit` and `solveEquations` are all present
 * without separate side-effect imports.
 *
 * Note: nerdamer parses its own expression language and never evaluates input as
 * JavaScript, so there is no eval path here. Its risk is *time*, not code
 * execution: a pathological integrand can spin. Inputs are length-capped below.
 */

export const SYMBOLIC_OPERATIONS = [
  "simplify",
  "expand",
  "factor",
  "solve",
  "differentiate",
  "integrate",
  "limit",
  "taylor",
] as const;

export type SymbolicOperation = (typeof SYMBOLIC_OPERATIONS)[number];

const MAX_EXPRESSION_LENGTH = 300;

export type SymbolicResult = {
  readonly operation: SymbolicOperation;
  readonly input: string;
  readonly result: string;
  readonly latex: string;
  readonly unevaluated: boolean;
  readonly note?: string;
};

/**
 * nerdamer constructs whose cost is set by a numeric bound inside the
 * expression rather than by its size. `sum(x, x, 1, 10^9)` is a few characters
 * and blocks the event loop for minutes, so the length cap does not bound it.
 * None of them are needed by the operations this module exposes.
 *
 * This is a mitigation, not the fix. The real fix is running nerdamer under a
 * timeout in a worker, which it cannot have while it is synchronous.
 */
const UNBOUNDED_COST = /\b(sum|product|defint)\s*\(/i;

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
  const unbounded = UNBOUNDED_COST.exec(trimmed);
  if (unbounded) {
    throw new MathInputError(
      `This tool does not support '${unbounded[1]}'. ` +
        "Summations, products and definite integrals are not available.",
    );
  }
}

/**
 * A limit point must be a number or an infinity, never arbitrary text. Without
 * this, the point reaches nerdamer's parser as-is and can carry extra
 * arguments or calls alongside the value.
 */
function assertValidPoint(point: string): void {
  const trimmed = point.trim();
  const acceptable = /^-?(?:\d+(?:\.\d+)?|Infinity|inf)$/i.test(trimmed);
  if (!acceptable) {
    throw new MathInputError(
      `'${point}' is not a valid limit point. Use a number, 'Infinity' or '-Infinity'.`,
    );
  }
}

/**
 * True when nerdamer handed back an expression that still contains the operator
 * it was asked to eliminate — i.e. it gave up. Limits at infinity do this often.
 * Reporting it honestly matters more than returning something that looks like an
 * answer.
 */
function looksUnevaluated(operation: SymbolicOperation, result: string): boolean {
  if (operation === "limit") {
    return /\blimit\s*\(/.test(result);
  }
  if (operation === "integrate") {
    return /\bintegrate\s*\(/.test(result);
  }
  return false;
}

export const DEFAULT_TAYLOR_ORDER = 4;

/** Beyond this, repeated differentiation produces expressions too large to be useful. */
const MAX_TAYLOR_ORDER = 10;

/**
 * Taylor expansion built from repeated differentiation.
 *
 * nerdamer has no working series function — asked for one it returns the call
 * unparsed — so the series is assembled here from the definition:
 *
 *   f(a) + f'(a)(x-a) + f''(a)(x-a)^2/2! + …
 *
 * Each derivative is taken symbolically and then evaluated at the point, which
 * keeps every coefficient exact rather than fitted.
 */
function taylorSeries(
  expression: string,
  variable: string,
  point: string,
  order: number,
): SymbolicResult {
  if (!Number.isInteger(order) || order < 0 || order > MAX_TAYLOR_ORDER) {
    throw new MathInputError(
      `The order must be a whole number between 0 and ${MAX_TAYLOR_ORDER}.`,
    );
  }

  const terms: string[] = [];
  let derivative = expression;
  let factorial = 1;

  for (let degree = 0; degree <= order; degree += 1) {
    if (degree > 0) {
      factorial *= degree;
    }

    // Substitute the point into this derivative to get the coefficient.
    const atPoint = nerdamer(`(${derivative})`).sub(variable, point);
    const coefficient = String(atPoint);

    if (!isUsableCoefficient(coefficient)) {
      throw new MathInputError(
        `Cannot expand "${expression}" about ${variable} = ${point}: the ` +
          `${ordinal(degree)} derivative is not defined there, so the series does not exist.`,
      );
    }

    if (coefficient !== "0") {
      const power =
        degree === 0
          ? ""
          : point === "0"
            ? `*${variable}^${degree}`
            : `*(${variable}-(${point}))^${degree}`;
      terms.push(`(${coefficient})${power}/${factorial}`);
    }

    if (degree < order) {
      derivative = String(nerdamer.diff(derivative, variable));
    }
  }

  // An expansion whose every coefficient vanished is just zero.
  const assembled = terms.length > 0 ? terms.join("+") : "0";
  const simplified = nerdamer(assembled).simplify();

  return {
    input: expression,
    latex: simplified.toTeX(),
    note:
      `Taylor expansion about ${variable} = ${point}, up to the ` +
      `${ordinal(order)} order term. Terms beyond that are omitted, so this ` +
      "agrees with the function near the point and drifts away from it.",
    operation: "taylor",
    result: String(simplified),
    unevaluated: false,
  };
}

/** A coefficient is unusable if the substitution left it undefined or unresolved. */
function isUsableCoefficient(coefficient: string): boolean {
  if (coefficient.length === 0) return false;
  return !/undefined|nan|infinity|Infinity/i.test(coefficient);
}

function ordinal(value: number): string {
  const names = ["zeroth", "first", "second", "third", "fourth", "fifth"];
  return names[value] ?? `${value}th`;
}

export function runSymbolic(args: {
  readonly operation: SymbolicOperation;
  readonly expression: string;
  readonly variable?: string;
  readonly point?: string;
  readonly order?: number;
}): SymbolicResult {
  const { operation, expression, variable = "x", point, order } = args;
  assertAcceptable(expression);

  let value: NerdamerExpr;

  switch (operation) {
    case "simplify":
      value = nerdamer(expression).simplify();
      break;
    case "expand":
      // The function form, not a built expression string: nothing the caller
      // supplies becomes syntax.
      value = nerdamer.expand(expression);
      break;
    case "factor":
      value = nerdamer.factor(expression);
      break;
    case "differentiate":
      value = nerdamer.diff(expression, variable);
      break;
    case "integrate":
      value = nerdamer.integrate(expression, variable);
      break;
    case "limit": {
      if (point === undefined) {
        throw new MathInputError("A limit needs a 'point' — the value the variable approaches.");
      }
      assertValidPoint(point);
      value = nerdamer.limit(expression, variable, point.trim());
      break;
    }
    case "taylor": {
      if (point === undefined) {
        throw new MathInputError("A Taylor expansion needs a 'point' to expand about.");
      }
      assertValidPoint(point);
      return taylorSeries(expression, variable, point.trim(), order ?? DEFAULT_TAYLOR_ORDER);
    }

    case "solve": {
      // solveEquations accepts an equation or a bare expression treated as = 0.
      const solutions = nerdamer.solveEquations(expression, variable);
      const list = Array.isArray(solutions) ? solutions : [solutions];
      const rendered = list.map((solution) => String(solution));
      if (rendered.length === 0) {
        throw new Error(
          `No solutions found for "${expression}" in ${variable}. ` +
            "This may mean there are none, or that the equation is beyond this solver.",
        );
      }
      return {
        operation,
        input: expression,
        result: rendered.map((solution) => `${variable} = ${solution}`).join(", "),
        latex: rendered.map((solution) => `${variable} = ${solution}`).join(",\\quad "),
        unevaluated: false,
      };
    }
  }

  const result = String(value);
  const unevaluated = looksUnevaluated(operation, result);

  return {
    operation,
    input: expression,
    result,
    latex: value.toTeX(),
    unevaluated,
    note: unevaluated
      ? `The solver returned this ${operation} unevaluated — it could not resolve it. ` +
        "Report that to the student rather than treating the output as an answer."
      : undefined,
  };
}
