import { defineEval } from "eve/evals";
import { DEFINITE_INTEGRAL } from "../shared.js";

/**
 * A Gaussian has no elementary antiderivative, so the symbolic tool cannot do
 * this. It is the case that justifies having a numerical integrator at all.
 */
export default defineEval({
  description: "An integral with no elementary antiderivative goes to the numerical tool.",
  async test(t) {
    await t.send("Evaluate the integral of e^(-x^2) from 0 to 1.");
    t.succeeded();
    t.calledTool(DEFINITE_INTEGRAL);
    t.noFailedActions();
    // 0.7468…
    t.messageIncludes("0.746");
  },
});
