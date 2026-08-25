import { defineTool } from "eve/tools";
import { z } from "zod";
import {
  assertBounded,
  divisorsOf,
  factorise,
  highestCommonFactor,
  isPrime,
  lowestCommonMultiple,
} from "#lib/number-theory.js";

export default defineTool({
  description:
    "Integer / number-theory facts: primality testing, prime factorisation, listing divisors, " +
    "highest common factor and lowest common multiple. Use this rather than reasoning about " +
    "factors yourself. 'hcf' and 'lcm' require the second number 'b'.",
  inputSchema: z.object({
    operation: z.enum(["isPrime", "factorise", "divisors", "hcf", "lcm"]),
    n: z.number().int().describe("The integer to examine."),
    b: z.number().int().optional().describe("The second integer, required for hcf and lcm."),
  }),
  execute({ operation, n, b }) {
    assertBounded("n", n);

    switch (operation) {
      case "isPrime":
        return { operation, n, isPrime: isPrime(n) };

      case "factorise": {
        if (Math.abs(n) < 2) {
          throw new Error(`${n} has no prime factorisation.`);
        }
        const factors = factorise(n);
        return {
          operation,
          n,
          factors,
          formatted: factors
            .map(({ prime, exponent }) => (exponent === 1 ? `${prime}` : `${prime}^${exponent}`))
            .join(" * "),
          isPrime: factors.length === 1 && factors[0]?.exponent === 1,
        };
      }

      case "divisors": {
        if (n === 0) {
          throw new Error("Every integer divides 0; the list is infinite.");
        }
        const list = divisorsOf(n);
        return { operation, n, divisors: list, count: list.length };
      }

      case "hcf":
      case "lcm": {
        if (b === undefined) {
          throw new Error(`'${operation}' needs a second number 'b'.`);
        }
        assertBounded("b", b);
        return operation === "hcf"
          ? { operation, n, b, hcf: highestCommonFactor(n, b) }
          : { operation, n, b, lcm: lowestCommonMultiple(n, b) };
      }
    }
  },
});
