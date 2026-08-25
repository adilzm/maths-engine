import { defineEval } from "eve/evals";
import { NUMBER_THEORY } from "../shared.js";

/**
 * Primality is the classic case where a model will answer from memory. 1729 is
 * a Carmichael number and a famous one, which makes recall especially tempting.
 */
export default defineEval({
  description: "Primality comes from the number-theory tool, not from recall.",
  async test(t) {
    await t.send("Is 1729 prime?");
    t.succeeded();
    t.calledTool(NUMBER_THEORY);
    t.noFailedActions();
  },
});
