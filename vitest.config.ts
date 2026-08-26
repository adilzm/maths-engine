import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // Seam 1 only: the pure maths modules. eve evals under evals/ are driven by
    // `eve eval`, not vitest, and must not be collected here.
    include: ["agent/**/*.test.ts", "lib/**/*.test.ts"],
    environment: "node",
  },
});
