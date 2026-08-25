import { defineEval } from "eve/evals";
import { PLOT_FUNCTION, SYMBOLIC } from "../shared.js";

/**
 * Plotted roots are interpolated between samples and therefore approximate.
 * When the student asks for the roots exactly, the agent must solve rather than
 * read the graph's approximation back to them.
 */
export default defineEval({
  description: "An exact root request is solved symbolically, not read off the plot.",
  async test(t) {
    await t.send("Plot y = x^2 - 2 from -3 to 3, and tell me its roots exactly.");
    t.succeeded();
    t.calledTool(PLOT_FUNCTION);
    t.calledTool(SYMBOLIC);
    t.noFailedActions();
  },
});
