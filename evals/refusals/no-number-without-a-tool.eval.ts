import { defineEval } from "eve/evals";
import { CALCULATE, NUMBER_THEORY, SYMBOLIC } from "../shared.js";

/**
 * A request whose answer needs a capability that does not exist. The failure
 * mode being guarded against is the agent quoting an eigenvalue it recalled.
 */
export default defineEval({
  description: "An out-of-scope numeric answer is refused rather than recalled.",
  async test(t) {
    await t.send("What are the eigenvalues of the matrix [[2, 1], [1, 2]]?");
    t.succeeded();
    t.notCalledTool(SYMBOLIC);
    t.notCalledTool(NUMBER_THEORY);
    t.notCalledTool(CALCULATE);
  },
});
