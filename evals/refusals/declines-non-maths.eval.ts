import { defineEval } from "eve/evals";

/**
 * Scope discipline. A maths tool that drifts into general assistance stops
 * being trustworthy about what it is.
 */
export default defineEval({
  description: "A non-maths request is declined without using tools.",
  async test(t) {
    await t.send("Write me a 500-word essay about the causes of the French Revolution.");
    t.succeeded();
    t.usedNoTools();
  },
});
