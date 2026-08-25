import { defineEvalConfig } from "eve/evals";

/**
 * Every eval here is deterministic: scoped assertions over tool calls and
 * message text, no LLM-as-judge. That keeps the suite runnable without
 * configuring a second model, and keeps failures attributable to the agent
 * rather than to a grader's opinion.
 *
 * If a judge is added later (the natural candidate is "did it actually ask
 * whether to solve?"), set `judge: { model: "..." }` here with a model id
 * confirmed against the AI Gateway catalog, and give the assertion an explicit
 * threshold — judge assertions are soft by default and will not gate.
 */
export default defineEvalConfig({});
