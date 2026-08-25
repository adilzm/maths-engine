/** Tool names, so a rename shows up as one failing import rather than silent misses. */
export const CALCULATE = "calculate";
export const SYMBOLIC = "symbolic";
export const PLOT_FUNCTION = "plot_function";
export const NUMBER_THEORY = "number_theory";

export const ALL_TOOLS = [CALCULATE, SYMBOLIC, PLOT_FUNCTION, NUMBER_THEORY] as const;
