import { defineTool } from "eve/tools";
import { z } from "zod";
import {
  DocumentSearchError,
  RELEVANCE_FLOOR,
  searchDocuments,
} from "#lib/document-search.js";

export default defineTool({
  description:
    "Search the indexed exam documents (Edexcel A-level mark schemes and the subject " +
    "specification) and return the passages that best match a question. " +
    "Use this for what the specification requires, how a type of question is marked, " +
    "what an examiner accepts or condones, and what a particular paper asked. " +
    "It retrieves PASSAGES, not answers: quote them and name the file they came from. " +
    "Do NOT use it to obtain a number or a result - those come from calculate, symbolic " +
    "or number_theory. If the passages do not answer the question, say so.",
  inputSchema: z.object({
    question: z
      .string()
      .min(1)
      .max(300)
      .describe(
        "What to look for, as a natural-language question. Phrase it the way the " +
          "documents would (e.g. 'how are method marks awarded', 'what does the spec " +
          "require for parametric equations') rather than as a bare keyword.",
      ),
    source: z
      .string()
      .max(80)
      .optional()
      .describe(
        "Optional exact filename to search within, e.g. '2024 P2.pdf'. Use only when " +
          "the student named a specific paper. Omit to search everything.",
      ),
    topK: z
      .number()
      .int()
      .min(1)
      .max(8)
      .default(5)
      .describe("How many passages to return. 5 is a good default."),
  }),
  async execute(input) {
    try {
      return await searchDocuments(input);
    } catch (error) {
      if (error instanceof DocumentSearchError) {
        throw error;
      }
      const detail = error instanceof Error ? error.message : String(error);
      throw new Error(
        `Could not search the documents: ${detail}. Tell the student the search failed ` +
          "rather than answering from memory.",
      );
    }
  },

  /**
   * The model gets the passage text - that is the point of the tool - but not
   * the scores, and it gets the citation rules alongside every result rather
   * than relying on the system prompt alone.
   *
   * Scores are withheld deliberately. They are meaningful only against measured
   * bands for this corpus, and a model handed "0.73" will reason about it as
   * though it were a confidence. The floor comparison is made here instead, and
   * only its conclusion is passed on. The UI still shows the numbers, where a
   * human can weigh them.
   */
  toModelOutput(output) {
    if (output.chunks.length === 0) {
      return {
        type: "text",
        value:
          output.source === undefined
            ? "The search returned nothing at all. Tell the student you found no relevant " +
              "passage in the documents, and do not answer from memory."
            : `The search returned nothing from "${output.source}". Either that file is not ` +
              "in the corpus or it holds nothing matching. Say so rather than guessing.",
      };
    }

    if (output.belowFloor) {
      return {
        type: "text",
        value:
          "NOTHING RELEVANT. Every passage scored below the relevance floor for this " +
          `corpus (${RELEVANCE_FLOOR}), which on measured bands means the question is ` +
          "outside what these documents cover. Tell the student the documents do not " +
          "cover it. Do not quote these passages and do not answer from memory.",
      };
    }

    const passages = output.chunks.map(
      (chunk, index) =>
        `[${index + 1}] from ${chunk.source} (chunk ${chunk.chunkIndex}):\n${chunk.text}`,
    );

    return {
      type: "text",
      value: [
        `Retrieved ${output.chunks.length} passage(s) for "${output.question}".`,
        "",
        ...passages,
        "",
        "How to use these:",
        "- Quote them. Reproduce the wording verbatim; do not paraphrase and do not tidy up " +
          "the mathematics. These are extracted from PDFs and the notation is often mangled " +
          "(collapsed fractions, orphaned subscripts, stray table pipes). Mangled text quoted " +
          "as-is is honest; mangled text smoothed into clean-looking maths is a fabrication.",
        "- Cite the source filename every time you use a passage.",
        "- A number inside a passage belongs to that paper's question, not to the student's. " +
          "Never restate one as your own result and never feed one to calculate. Numbers you " +
          "state still come from calculate, symbolic or number_theory.",
        "- If the passages are about the topic but do not actually answer the question, say " +
          "exactly that. Clearing the relevance floor does not mean the answer is present.",
      ].join("\n"),
    };
  },
});
