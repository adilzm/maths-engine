import { defineTool } from "eve/tools";
import { z } from "zod";
import { MathInputError } from "#lib/safe-math.js";
import { runSymbolic, SYMBOLIC_OPERATIONS } from "#lib/symbolic-engine.js";

export default defineTool({
  description:
    "Perform an algebraic or calculus operation on an expression and return an EXPRESSION " +
    "(not a number). Use for simplify, expand, factor, solve, differentiate, integrate and " +
    "limit and taylor. If you then need a numeric value, pass the returned expression to " +
    "'calculate'. Differentiating with respect to a named 'variable' gives partial " +
    "derivatives, so gradients are several calls. There is NO support for differential " +
    "equations, matrix factorisations or proofs — say so rather than improvising. Limits at " +
    "infinity frequently come back unevaluated; check the 'unevaluated' flag before quoting a " +
    "result.",
  inputSchema: z.object({
    operation: z.enum(SYMBOLIC_OPERATIONS).describe("The operation to perform."),
    expression: z
      .string()
      .min(1)
      .max(300)
      .describe("The expression, e.g. 'x^2*sin(x)'. For solve, an equation like 'x^2 - 4 = 0'."),
    variable: z
      .string()
      .min(1)
      .max(10)
      .default("x")
      .describe("The variable to operate with respect to. Defaults to 'x'."),
    point: z
      .string()
      .max(30)
      .optional()
      .describe(
        "Required for 'limit' and 'taylor': the value the variable approaches, or the point " +
          "to expand about, e.g. '0' or 'Infinity'.",
      ),
    order: z
      .number()
      .int()
      .min(0)
      .max(10)
      .optional()
      .describe("For 'taylor': how many terms, i.e. the highest power kept. Defaults to 4."),
  }),
  outputSchema: z.object({
    operation: z.enum(SYMBOLIC_OPERATIONS),
    input: z.string(),
    result: z.string(),
    latex: z.string(),
    unevaluated: z.boolean(),
    note: z.string().optional(),
  }),
  execute(input) {
    try {
      return runSymbolic(input);
    } catch (error) {
      if (error instanceof MathInputError) {
        throw error;
      }
      const detail = error instanceof Error ? error.message : String(error);
      throw new Error(
        `Could not ${input.operation} "${input.expression}": ${detail}. ` +
          "This may be outside the solver's reach — tell the student rather than guessing.",
      );
    }
  },
});
