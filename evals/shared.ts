/** Tool names, so a rename shows up as one failing import rather than silent misses. */
export const CALCULATE = "calculate";
export const SYMBOLIC = "symbolic";
export const PLOT_FUNCTION = "plot_function";
export const NUMBER_THEORY = "number_theory";
export const MATRIX = "matrix";
export const DEFINITE_INTEGRAL = "definite_integral";

export const ALL_TOOLS = [
  CALCULATE,
  SYMBOLIC,
  PLOT_FUNCTION,
  NUMBER_THEORY,
  MATRIX,
  DEFINITE_INTEGRAL,
] as const;
