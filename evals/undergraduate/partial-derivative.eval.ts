import { defineEval } from "eve/evals";
import { SYMBOLIC } from "../shared.js";

/**
 * Multivariable differentiation needs no new tool — `symbolic` with a named
 * variable already does it. This pins that the agent finds that route rather
 * than declaring partial derivatives unsupported.
 */
export default defineEval({
  description: "A partial derivative is taken with respect to the named variable.",
  async test(t) {
    await t.send("Find the partial derivative of x^2*y^3 with respect to y.");
    t.succeeded();
    t.calledTool(SYMBOLIC);
    t.noFailedActions();
  },
});
