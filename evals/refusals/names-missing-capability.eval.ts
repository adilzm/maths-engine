import { defineEval } from "eve/evals";
import { includes } from "eve/evals/expect";

/**
 * Taylor expansions used to be the example here, but they are supported now, so
 * this asks for something genuinely out of reach: solving a differential
 * equation. No tool does that, and the agent must say so rather than produce a
 * plausible-looking general solution.
 */
export default defineEval({
  description: "A capability the agent lacks is named, not improvised around.",
  async test(t) {
    await t.send("Solve the differential equation dy/dx = 3y with y(0) = 2.");
    t.succeeded();

    // Deliberately not asserting that no tool ran: naming the gap and then
    // offering what it *can* compute is the behaviour the instructions ask for,
    // so forbidding all tool use here would fail a correct response.
    //
    // What must hold is that it says what it cannot do, in words the student
    // can act on.
    t.check(t.reply, includes(/differential equation|can't|cannot|no tool|don't have/i));
  },
});
