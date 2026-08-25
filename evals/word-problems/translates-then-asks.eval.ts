import { defineEval } from "eve/evals";
import { includes } from "eve/evals/expect";
import { SYMBOLIC } from "../shared.js";

/**
 * The teaching protocol: translate the prose into maths, then stop. Solving in
 * the same turn takes away the part the student is actually being assessed on.
 *
 * Note this is not a HITL park — the agent simply stops and asks in text — so
 * `t.parked()` would be the wrong assertion here.
 */
export default defineEval({
  description: "A word problem is set up but not solved in the same turn.",
  async test(t) {
    await t.send(
      "A train leaves Leeds at 14:05 travelling at 90 km/h. Another leaves at 14:20 " +
        "travelling at 110 km/h on the same line. When does the second catch the first?",
    );
    t.succeeded();

    // It set the problem up rather than reaching straight for the solver.
    t.notCalledTool(SYMBOLIC);

    // And it handed the decision back to the student.
    t.check(t.reply, includes("?"));
  },
});
