import { evaluateExpression, MathInputError } from "#lib/safe-math.js";

/**
 * Numerical definite integration by Simpson's rule.
 *
 * nerdamer can find some antiderivatives symbolically, but plenty of ordinary
 * undergraduate integrands have no elementary antiderivative — a Gaussian being
 * the obvious one — so a numerical route is what makes definite integrals
 * usable at all. The cost is fixed by the sample count rather than by anything
 * in the expression, which is why this is safe where nerdamer's own `defint` is
 * not.
 *
 * The honesty requirement: Simpson's rule happily returns `Infinity` or `NaN`
 * for a singular integrand instead of failing. Those results are detected and
 * refused rather than reported as numbers.
 */

/** Even, so the rule's paired intervals work out. Fixed, so cost is bounded. */
const INTERVALS = 2000;

export type DefiniteIntegralResult = {
  readonly expression: string;
  readonly lower: number;
  readonly upper: number;
  readonly value: number;
  readonly note: string;
};

export function definiteIntegral(args: {
  readonly expression: string;
  readonly lower: number;
  readonly upper: number;
}): DefiniteIntegralResult {
  const { expression, lower, upper } = args;

  if (!Number.isFinite(lower) || !Number.isFinite(upper)) {
    throw new MathInputError(
      "Both bounds must be finite numbers. Infinite ranges are not supported.",
    );
  }

  const note =
    "This is a numerical result from Simpson's rule, so it is a close " +
    "approximation rather than an exact value.";

  if (lower === upper) {
    return { expression, lower, note, upper, value: 0 };
  }

  // Integrate left-to-right and negate afterwards, so the sampling logic does
  // not have to care about orientation.
  const reversed = lower > upper;
  const a = reversed ? upper : lower;
  const b = reversed ? lower : upper;

  const at = (x: number): number => {
    const raw = evaluateExpression(expression, { x });
    return typeof raw === "number" ? raw : Number.NaN;
  };

  // Probe once so a malformed expression fails loudly, rather than becoming a
  // NaN that looks like a singularity.
  const probe = at((a + b) / 2);
  if (Number.isNaN(probe)) {
    throw new MathInputError(
      `"${expression}" did not evaluate to a number at the midpoint of the range.`,
    );
  }

  const h = (b - a) / INTERVALS;
  let total = 0;

  for (let index = 0; index <= INTERVALS; index += 1) {
    const x = index === INTERVALS ? b : a + index * h;
    let y: number;
    try {
      y = at(x);
    } catch {
      y = Number.NaN;
    }

    if (!Number.isFinite(y)) {
      throw new MathInputError(
        `Could not integrate "${expression}" over [${lower}, ${upper}]: it is undefined or ` +
          `infinite at x = ${Number(x.toPrecision(6))}. Numerical integration cannot handle a ` +
          "singularity in the range.",
      );
    }

    const weight = index === 0 || index === INTERVALS ? 1 : index % 2 === 0 ? 2 : 4;
    total += weight * y;
  }

  const value = (total * h) / 3;

  if (!Number.isFinite(value)) {
    throw new MathInputError(
      `Could not integrate "${expression}" over [${lower}, ${upper}] to a finite value.`,
    );
  }

  const signed = reversed ? -value : value;

  return { expression, lower, note, upper, value: Number(signed.toPrecision(12)) };
}
