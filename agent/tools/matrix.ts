import { defineTool } from "eve/tools";
import { z } from "zod";
import { MATRIX_OPERATIONS, runMatrixOperation } from "#lib/linear-algebra.js";
import { MathInputError } from "#lib/safe-math.js";

export default defineTool({
  description:
    "Linear algebra on numeric matrices: determinant, inverse, eigenvalues, matrix product, " +
    "transpose, and solving a linear system. Matrices are given as arrays of rows, up to " +
    "10x10. Eigenvalues are numerical approximations, not exact values — the tool says so, and " +
    "you must pass that on. There is no support for rank, SVD, LU factorisation, or symbolic " +
    "matrices; say so rather than improvising.",
  inputSchema: z.object({
    operation: z.enum(MATRIX_OPERATIONS).describe("The operation to perform."),
    a: z
      .array(z.array(z.number()))
      .min(1)
      .describe("The matrix, as an array of rows, e.g. [[2,1],[1,2]]."),
    b: z
      .array(z.array(z.number()))
      .optional()
      .describe("The second matrix, required for 'multiply'."),
    vector: z
      .array(z.number())
      .optional()
      .describe("The right-hand side, required for 'solve'."),
  }),
  execute(input) {
    try {
      return runMatrixOperation(input);
    } catch (error) {
      if (error instanceof MathInputError) {
        throw error;
      }
      const detail = error instanceof Error ? error.message : String(error);
      throw new Error(`Could not ${input.operation} this matrix: ${detail}`);
    }
  },
});
