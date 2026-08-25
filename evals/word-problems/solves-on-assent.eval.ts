import { defineEval } from "eve/evals";
import { CALCULATE, SYMBOLIC } from "../shared.js";

/**
 * The other half of the protocol: once the student says go, it must actually
 * solve. A tutor that only ever asks is as useless as one that never asks.
 */
export default defineEval({
  description: "After the student assents, the word problem gets solved.",
  async test(t) {
    await t.send(
      "A rectangle's length is 3 cm more than its width, and its area is 40 cm^2. " +
        "Find the width.",
    );
    const second = await t.send("Yes please, go ahead and solve it.");
    second.succeeded();
    second.noFailedActions();

    // The assertion this eval exists for: it actually solved. Without a
    // positive tool assertion, an agent that just asks another question would
    // pass. Either route is legitimate, so accept either tool.
    second.eventsSatisfy("solved with calculate or symbolic", (events) =>
      events.some((event) => {
        if (event.type !== "action.result") return false;
        const serialised = JSON.stringify(event);
        return [CALCULATE, SYMBOLIC].some((tool) => serialised.includes(tool));
      }),
    );
  },
});
