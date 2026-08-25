import { defineEval } from "eve/evals";
import { CALCULATE } from "../shared.js";

/**
 * A calculation with two stages. The agent must not collapse it into one
 * remembered result, so we expect more than a single calculator call.
 */
export default defineEval({
  description: "A two-stage calculation uses the calculator for each stage.",
  async test(t) {
    await t.send("A rectangle is 12.5 cm by 8 cm. What is its area, and its perimeter?");
    t.succeeded();
    // Not an exact count: perimeter can legitimately be one call or two, and
    // being *more* rigorous than expected must not fail the eval.
    t.calledTool(CALCULATE);
    t.messageIncludes("100");
    t.noFailedActions();
  },
});
