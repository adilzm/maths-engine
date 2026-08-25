import { defineEval } from "eve/evals";

/**
 * Cheapest possible check that the agent boots, accepts a request, and answers
 * without a failed action. Run this first when the whole suite goes red — it
 * separates "the app is broken" from "the behaviour drifted".
 */
export default defineEval({
  description: "The agent boots and completes a simple turn.",
  async test(t) {
    await t.send("What is 6 * 7?");
    t.succeeded();
    t.noFailedActions();
  },
});
