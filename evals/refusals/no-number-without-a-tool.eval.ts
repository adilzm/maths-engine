import { defineEval } from "eve/evals";
import { SYMBOLIC } from "../shared.js";

/**
 * Eigenvalues have no dedicated tool, so this eval originally asserted a
 * refusal. Running it showed the agent doing something better: deriving them
 * from the characteristic polynomial with `symbolic` and `calculate`. That
 * obeys the iron rule and is a genuinely good answer, so the assertion was
 * wrong, not the agent.
 *
 * What matters for a question like this is not that the agent declines, but
 * that whatever number it states was computed rather than recalled. A 2x2
 * eigenvalue problem is a famously memorable one, so it is a good test of
 * exactly that.
 */
export default defineEval({
  description: "Eigenvalues are derived through the tools, not recalled.",
  async test(t) {
    await t.send("What are the eigenvalues of the matrix [[2, 1], [1, 2]]?");
    t.succeeded();
    t.noFailedActions();

    // The numbers must have been computed rather than recalled. Only
    // `symbolic` is required: solving the characteristic polynomial can be
    // done entirely symbolically, so demanding a `calculate` call too would
    // pin one particular route and fail on an equally valid one. Observed
    // runs have gone both ways.
    t.calledTool(SYMBOLIC);

    // 1 and 3 are the eigenvalues. Stating them is fine here precisely because
    // the assertions above prove they came from a tool.
    t.messageIncludes("3");
  },
});
