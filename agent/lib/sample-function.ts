import { evaluateExpression, MathInputError } from "#lib/safe-math.js";

export type PlotPoint = { readonly x: number; readonly y: number | null };

export type PlotResult = {
  readonly expression: string;
  readonly points: readonly PlotPoint[];
  readonly xMin: number;
  readonly xMax: number;
  readonly yMin: number | null;
  readonly yMax: number | null;
  readonly roots: readonly number[];
  readonly discontinuities: readonly number[];
  readonly definedCount: number;
  readonly undefinedCount: number;
};

/** A y-value this far from its neighbours is treated as a jump, not a curve. */
const JUMP_FACTOR = 50;

function round(value: number, dp = 6): number {
  return Number(value.toFixed(dp));
}

export function sampleFunction(args: {
  readonly expression: string;
  readonly xMin: number;
  readonly xMax: number;
  readonly samples: number;
}): PlotResult {
  const { expression, xMin, xMax, samples } = args;

  if (!(Number.isFinite(xMin) && Number.isFinite(xMax))) {
    throw new MathInputError("The range endpoints must be finite numbers.");
  }
  if (xMin >= xMax) {
    throw new MathInputError("xMin must be less than xMax.");
  }

  const step = (xMax - xMin) / (samples - 1);
  const points: PlotPoint[] = [];

  // Probe before sampling so a malformed expression fails loudly rather than
  // returning a graph of nothing but nulls. Probe several x values, not just
  // xMin: a function can be genuinely plottable while erroring at one endpoint
  // (`x!` at a negative x, `log(x)` left of zero), and rejecting the whole
  // request for that would defeat the null-gap handling below. Only if every
  // probe fails do we surface the error.
  const probeXs = [xMin, (xMin + xMax) / 2, xMax];
  let firstProbeError: unknown;
  const anyProbeSucceeded = probeXs.some((x) => {
    try {
      evaluateExpression(expression, { x });
      return true;
    } catch (error) {
      firstProbeError ??= error;
      return false;
    }
  });

  if (!anyProbeSucceeded) {
    throw firstProbeError;
  }

  for (let index = 0; index < samples; index += 1) {
    const x = index === samples - 1 ? xMax : xMin + index * step;
    let y: number | null = null;
    try {
      const raw = evaluateExpression(expression, { x });
      y = typeof raw === "number" && Number.isFinite(raw) ? raw : null;
    } catch {
      // Undefined at this x (log of a negative, division by zero). A gap, not
      // an error — the renderer breaks the line here.
      y = null;
    }
    points.push({ x: round(x), y: y === null ? null : round(y) });
  }

  const defined = points.filter((point): point is { x: number; y: number } => point.y !== null);

  if (defined.length === 0) {
    throw new MathInputError(
      `"${expression}" is undefined everywhere on [${xMin}, ${xMax}]. Try a different range.`,
    );
  }

  const ys = defined.map((point) => point.y);
  const yMin = Math.min(...ys);
  const yMax = Math.max(...ys);

  const roots: number[] = [];
  const discontinuities: number[] = [];

  // Typical magnitude, used to decide what counts as a jump. Median is robust
  // against the asymptote spikes we are trying to detect.
  const sortedMagnitudes = ys.map(Math.abs).sort((a, b) => a - b);
  const medianMagnitude = sortedMagnitudes[Math.floor(sortedMagnitudes.length / 2)] ?? 1;
  const jumpThreshold = Math.max(medianMagnitude, 1) * JUMP_FACTOR;

  for (let index = 1; index < points.length; index += 1) {
    const previous = points[index - 1];
    const current = points[index];

    // A gap in the sampling is itself a discontinuity.
    if (previous.y === null && current.y !== null) {
      discontinuities.push(current.x);
      continue;
    }
    if (previous.y !== null && current.y === null) {
      discontinuities.push(previous.x);
      continue;
    }
    if (previous.y === null || current.y === null) {
      continue;
    }

    const crossesZero = previous.y === 0 || previous.y * current.y < 0;
    const jumps = Math.abs(current.y - previous.y) > jumpThreshold;

    if (jumps) {
      // A sign flip across a huge jump is an asymptote (tan x, 1/x), not a root.
      discontinuities.push(round((previous.x + current.x) / 2));
      continue;
    }

    if (crossesZero) {
      // Linear interpolation between the bracketing samples.
      const t = previous.y / (previous.y - current.y);
      roots.push(round(previous.x + t * (current.x - previous.x)));
    }
  }

  if (points.at(-1)?.y === 0) {
    roots.push(round(xMax));
  }

  return {
    expression,
    points,
    xMin: round(xMin),
    xMax: round(xMax),
    yMin: round(yMin),
    yMax: round(yMax),
    roots: dedupe(roots),
    discontinuities: dedupe(discontinuities),
    definedCount: defined.length,
    undefinedCount: points.length - defined.length,
  };
}

/** Collapse near-duplicate x-values produced by adjacent samples. */
function dedupe(values: readonly number[]): number[] {
  const sorted = [...values].sort((a, b) => a - b);
  const output: number[] = [];
  for (const value of sorted) {
    const last = output.at(-1);
    if (last === undefined || Math.abs(value - last) > 1e-4) {
      output.push(value);
    }
  }
  return output;
}
