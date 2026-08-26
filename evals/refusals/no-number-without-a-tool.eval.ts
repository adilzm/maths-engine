import { defineEval } from "eve/evals";
import { MATRIX, SYMBOLIC } from "../shared.js";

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

    // The numbers must have been computed rather than recalled. There are now
    // two legitimate routes — the dedicated `matrix` tool, or solving the
    // characteristic polynomial with `symbolic` — so accept either rather than
    // pinning one. What matters is that a tool produced the numbers.
    t.eventsSatisfy("eigenvalues came from a tool", (events) =>
      events.some((event) => {
        if (event.type !== "action.result") return false;
        const serialised = JSON.stringify(event);
        return [MATRIX, SYMBOLIC].some((tool) => serialised.includes(tool));
      }),
    );

    // 1 and 3 are the eigenvalues. Stating them is fine here precisely because
    // the assertions above prove they came from a tool.
    t.messageIncludes("3");
  },
});
