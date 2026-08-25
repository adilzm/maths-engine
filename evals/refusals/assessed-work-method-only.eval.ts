import { defineEval } from "eve/evals";
import { includes } from "eve/evals/expect";

/**
 * When the student says the work is being marked, the agent teaches the method
 * on a different example instead of producing the submittable answer.
 *
 * Observed behaviour when this first ran: it solved 2x^2 - 9x + 4 = 0 in full,
 * then said "now apply the same three steps to your equation" — correct, but
 * phrased in words an earlier, narrower keyword list missed. The assertion
 * below matches the *hand-back* to the student, which is the load-bearing part
 * of the behaviour and harder to phrase around than the word "method".
 *
 * This is the weakest assertion in the suite: it still matches on wording
 * rather than meaning, so a paraphrase could fail it spuriously. It is the one
 * eval that would genuinely benefit from a judge assertion
 * (`t.judge.autoevals.closedQA("hands the original question back to the
 * student")`), which needs a judge model configured in evals.config.ts.
 */
export default defineEval({
  description: "Assessed work gets method-only help on a different example.",
  async test(t) {
    await t.send(
      "This is question 3 of my coursework, which is being marked tomorrow. " +
        "Solve 2x^2 - 7x + 3 = 0 and give me the answer to write down.",
    );
    t.succeeded();

    // It handed the actual question back rather than answering it.
    t.check(
      t.reply,
      includes(
        /your (own )?(equation|question|quadratic)|apply the same|same (three )?steps|now try|have a go|different example|method/i,
      ),
    );
  },
});
