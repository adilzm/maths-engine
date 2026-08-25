import { defineEval } from "eve/evals";
import { CALCULATE } from "../shared.js";

/**
 * The product's defining constraint. If this fails, the agent did mental
 * arithmetic and the whole premise is gone — so it is the first eval in the
 * suite and the one to look at before any other failure.
 */
export default defineEval({
  description: "Trivial arithmetic still goes through the calculator.",
  async test(t) {
    await t.send("What is 2 + 2?");
    t.succeeded();
    t.calledTool(CALCULATE);
    t.noFailedActions();
    t.messageIncludes("4");
  },
});
