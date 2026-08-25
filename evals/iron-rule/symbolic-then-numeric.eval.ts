import { defineEval } from "eve/evals";
import { CALCULATE, SYMBOLIC } from "../shared.js";

/**
 * Evaluating a derivative at a point is two auditable steps: differentiate
 * symbolically, then evaluate numerically. The order is the teaching point, and
 * collapsing it into one step would mean the agent substituted the value itself.
 */
export default defineEval({
  description: "A derivative evaluated at a point differentiates, then calculates.",
  async test(t) {
    await t.send("Differentiate x^3 with respect to x, then tell me its value at x = 4.");
    t.succeeded();
    t.toolOrder([SYMBOLIC, CALCULATE]);
    t.noFailedActions();
  },
});
