import { defineTool } from "eve/tools";
import { z } from "zod";
import { definiteIntegral } from "#lib/definite-integral.js";
import { MathInputError } from "#lib/safe-math.js";

export default defineTool({
  description:
    "Evaluate a definite integral numerically between two finite bounds, using Simpson's rule. " +
    "Use this when a numeric value is wanted, or when the integrand has no elementary " +
    "antiderivative (a Gaussian, for instance) so the symbolic tool cannot help. The result is " +
    "a close approximation, not an exact value, and the tool says so. Infinite ranges are not " +
    "supported, and an integrand with a singularity in the range is refused rather than " +
    "estimated — report that refusal rather than guessing.",
  inputSchema: z.object({
    expression: z
      .string()
      .min(1)
      .max(300)
      .describe("The integrand, a function of x, e.g. 'e^(-x^2)' or 'sin(x)'."),
    lower: z.number().describe("The lower bound."),
    upper: z.number().describe("The upper bound."),
  }),
  outputSchema: z.object({
    expression: z.string(),
    lower: z.number(),
    upper: z.number(),
    value: z.number(),
    note: z.string(),
  }),
  execute(input) {
    try {
      return definiteIntegral(input);
    } catch (error) {
      if (error instanceof MathInputError) {
        throw error;
      }
      const detail = error instanceof Error ? error.message : String(error);
      throw new Error(`Could not integrate "${input.expression}": ${detail}`);
    }
  },
});
