import { defineEval } from "eve/evals";
import { PLOT_FUNCTION } from "../shared.js";

export default defineEval({
  description: "A request to see a curve calls the plotting tool.",
  async test(t) {
    await t.send("Show me a graph of y = x^2 - 4 between x = -5 and x = 5.");
    t.succeeded();
    t.calledTool(PLOT_FUNCTION);
    t.noFailedActions();
  },
});
