import { defineEval } from "eve/evals";
import { CALCULATE } from "../shared.js";

/**
 * A student who has shown their own setup has already done the withheld part,
 * so the ask-first rule does not apply and the agent should get on with
 * checking it.
 */
export default defineEval({
  description: "A shown attempt is checked directly rather than re-set-up.",
  async test(t) {
    await t.send(
      "I set this up as 90*t = 110*(t - 0.25) and got t = 1.375 hours. Is that right?",
    );
    t.succeeded();
    t.noFailedActions();

    // It verified rather than deferring. maxToolCalls alone would be satisfied
    // by zero calls, so assert the calculator was actually used.
    t.calledTool(CALCULATE);
    t.maxToolCalls(8);
  },
});
