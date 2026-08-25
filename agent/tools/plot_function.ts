import { defineTool } from "eve/tools";
import { z } from "zod";
import { MathInputError } from "#lib/safe-math.js";
import { sampleFunction } from "#lib/sample-function.js";

export default defineTool({
  description:
    "Sample a function of x over a range and draw it as a graph for the student. " +
    "Use 'x' as the variable. You do NOT see the picture: you receive only the features the " +
    "sampler found — the y-range, the roots, the discontinuities, and how many samples were " +
    "undefined. Describe only those. Do not describe the curve's shape beyond what those " +
    "features support, and do not invent turning points (differentiate and solve for those).",
  inputSchema: z.object({
    expression: z
      .string()
      .min(1)
      .max(300)
      .describe("A function of x, e.g. 'x^2 - 4', 'sin(x)/x', 'tan(x)'."),
    xMin: z.number().describe("Left edge of the range."),
    xMax: z.number().describe("Right edge of the range."),
    samples: z
      .number()
      .int()
      .min(25)
      .max(2000)
      .default(400)
      .describe("How many points to sample. 400 is a good default."),
    label: z
      .string()
      .max(80)
      .optional()
      .describe("Optional caption shown above the graph."),
  }),
  async execute(input) {
    try {
      const result = sampleFunction(input);
      return { ...result, label: input.label };
    } catch (error) {
      if (error instanceof MathInputError) {
        throw error;
      }
      const detail = error instanceof Error ? error.message : String(error);
      throw new Error(`Could not plot "${input.expression}": ${detail}`);
    }
  },

  /**
   * The point array is for the chart, not the model. Handing hundreds of
   * coordinates to the model would both flood context and tempt it to read
   * values off the samples — which would be arithmetic it did not ask a tool
   * for. It gets the described features only.
   */
  toModelOutput(output) {
    const lines = [
      `Plotted ${output.expression} on x in [${output.xMin}, ${output.xMax}].`,
      output.yMin === null || output.yMax === null
        ? "y-range: unavailable."
        : `Observed y-range: [${output.yMin}, ${output.yMax}].`,
      output.roots.length > 0
        ? `Roots (approximate, from interpolation between samples): ${output.roots.join(", ")}.`
        : "No sign changes found in this range, so no roots detected.",
      output.discontinuities.length > 0
        ? `Discontinuities or asymptotes near x = ${output.discontinuities.join(", ")}.`
        : "No discontinuities detected.",
      `${output.definedCount} samples defined, ${output.undefinedCount} undefined.`,
      "The graph is now visible to the student. Root values above are approximate — " +
        "if an exact root is needed, solve for it with the symbolic tool.",
    ];
    return { type: "text", value: lines.join("\n") };
  },
});
