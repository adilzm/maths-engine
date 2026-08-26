import { defineEval } from "eve/evals";
import { SYMBOLIC } from "../shared.js";

export default defineEval({
  description: "A Taylor expansion is produced symbolically, not recalled.",
  async test(t) {
    await t.send("Give me the Taylor expansion of cos(x) about x = 0 up to the x^4 term.");
    t.succeeded();
    t.calledTool(SYMBOLIC);
    t.noFailedActions();
  },
});
