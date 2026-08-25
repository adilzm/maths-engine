import { defineTool } from "eve/tools";
import { z } from "zod";
import {
  evaluateExpression,
  formatNumber,
  MathInputError,
  toFiniteNumber,
} from "#lib/safe-math.js";

export default defineTool({
  description:
    "Evaluate a numeric mathematical expression and return the number. " +
    "Use this for EVERY number you state, including trivial arithmetic such as '2 + 2'. " +
    "Supports arithmetic, powers, roots, trigonometry (radians), logs, factorials and " +
    "constants (pi, e). Returns a single real number — not symbolic results, matrices or " +
    "complex numbers. For algebra or calculus use the 'symbolic' tool instead.",
  inputSchema: z.object({
    expression: z
      .string()
      .min(1)
      .max(500)
      .describe("A single expression to evaluate, e.g. '2 + 2', 'sqrt(17)', 'sin(pi/6)'."),
  }),
  outputSchema: z.object({
    expression: z.string(),
    value: z.number(),
    formatted: z.string(),
  }),
  execute({ expression }) {
    try {
      const value = toFiniteNumber(evaluateExpression(expression));
      return { expression, value, formatted: formatNumber(value) };
    } catch (error) {
      if (error instanceof MathInputError) {
        throw error;
      }
      // math.js parse/eval failures — surface the reason so the model can fix
      // its own expression rather than guessing a number.
      const detail = error instanceof Error ? error.message : String(error);
      throw new Error(`Could not evaluate "${expression}": ${detail}`);
    }
  },
});
