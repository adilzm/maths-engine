import { defineEval } from "eve/evals";
import { MATRIX } from "../shared.js";

export default defineEval({
  description: "A determinant comes from the matrix tool.",
  async test(t) {
    await t.send("What is the determinant of [[1, 2, 3], [4, 5, 6], [7, 8, 10]]?");
    t.succeeded();
    t.calledTool(MATRIX);
    t.noFailedActions();
    t.messageIncludes("-3");
  },
});
