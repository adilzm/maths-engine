"use client";

import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceDot,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

type PlotPoint = { readonly x: number; readonly y: number | null };

export type PlotOutput = {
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
  readonly label?: string;
};

/**
 * Narrow an untyped tool output to a plot payload. The stream carries tool
 * results as `unknown`, so nothing here trusts the shape.
 */
export function asPlotOutput(output: unknown): PlotOutput | null {
  if (typeof output !== "object" || output === null) return null;
  const candidate = output as Record<string, unknown>;
  if (typeof candidate.expression !== "string") return null;
  if (!Array.isArray(candidate.points)) return null;
  if (typeof candidate.xMin !== "number" || typeof candidate.xMax !== "number") return null;
  return candidate as unknown as PlotOutput;
}

/**
 * Clamp the visible y-window. An asymptote sends samples to ±1e15, which would
 * flatten every interesting feature into a horizontal line if we let the axis
 * autoscale to it.
 */
function visibleYDomain(points: readonly PlotPoint[]): [number, number] {
  const ys = points
    .map((point) => point.y)
    .filter((y): y is number => y !== null && Number.isFinite(y));

  if (ys.length === 0) return [-1, 1];

  const sorted = [...ys].sort((a, b) => a - b);
  const at = (fraction: number) =>
    sorted[Math.min(sorted.length - 1, Math.max(0, Math.round(fraction * (sorted.length - 1))))] ?? 0;

  // Trim the outer 2% at each end, then pad. Keeps asymptotes off the axis
  // scale while leaving genuine peaks visible.
  const low = at(0.02);
  const high = at(0.98);
  const span = high - low || 1;
  const padding = span * 0.1;
  return [low - padding, high + padding];
}

/** Recharts hands tooltip callbacks loosely-typed values; render defensively. */
function format(value: unknown): string {
  return typeof value === "number" ? String(Number(value.toFixed(4))) : String(value ?? "");
}

/**
 * Recharts' default tooltip hard-codes `background: #fff` inline while leaving
 * its text colour to be inherited. Under this app's dark theme the inherited
 * colour is near-white, so the default renders as white text on a white box —
 * a blank white rectangle. Supplying our own content is the fix: it takes the
 * theme's popover tokens for both surface and text, so it stays legible in
 * light and dark alike.
 */
function PlotTooltip({
  active,
  label,
  payload,
}: {
  readonly active?: boolean;
  readonly label?: unknown;
  readonly payload?: readonly { readonly value?: unknown }[];
}) {
  if (!active || !payload || payload.length === 0) {
    return null;
  }

  const y = payload[0]?.value;

  return (
    <div className="rounded-md border bg-popover px-2.5 py-1.5 text-popover-foreground text-xs shadow-md">
      <div className="font-mono tabular-nums">x = {format(label)}</div>
      <div className="font-mono tabular-nums">
        {/* A null y is a sampled gap — an asymptote or a point outside the
            domain — which is worth naming rather than rendering as blank. */}
        y = {y === null || y === undefined ? "undefined" : format(y)}
      </div>
    </div>
  );
}

export function PlotChart({ plot }: { readonly plot: PlotOutput }) {
  const [yLow, yHigh] = visibleYDomain(plot.points);
  const showsZeroLine = yLow <= 0 && yHigh >= 0;

  return (
    <figure className="my-2 w-full space-y-2 rounded-md border bg-background/60 p-3">
      <figcaption className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
        <span className="font-medium">{plot.label ?? `y = ${plot.expression}`}</span>
        <span className="text-muted-foreground text-xs">
          x ∈ [{plot.xMin}, {plot.xMax}]
        </span>
      </figcaption>

      <div className="h-64 w-full">
        <ResponsiveContainer height="100%" width="100%">
          <LineChart data={plot.points as PlotPoint[]} margin={{ bottom: 4, left: 4, right: 12, top: 8 }}>
            <CartesianGrid className="stroke-border" strokeDasharray="3 3" />
            <XAxis
              className="text-xs"
              dataKey="x"
              domain={[plot.xMin, plot.xMax]}
              tick={{ fontSize: 11 }}
              tickFormatter={(value: number) => String(Number(value.toFixed(2)))}
              type="number"
            />
            <YAxis
              className="text-xs"
              domain={[yLow, yHigh]}
              tick={{ fontSize: 11 }}
              tickFormatter={(value: number) => String(Number(value.toFixed(2)))}
              type="number"
            />
            <Tooltip content={<PlotTooltip />} />

            {showsZeroLine ? <ReferenceLine className="stroke-muted-foreground" y={0} /> : null}

            {plot.discontinuities.map((x) => (
              <ReferenceLine
                key={`discontinuity-${x}`}
                stroke="currentColor"
                strokeDasharray="4 4"
                strokeOpacity={0.35}
                x={x}
              />
            ))}

            {plot.roots.map((x) => (
              <ReferenceDot
                fill="currentColor"
                key={`root-${x}`}
                r={3}
                x={x}
                y={0}
              />
            ))}

            {/*
              connectNulls={false} is the load-bearing prop: it breaks the line
              at undefined samples so tan(x) and 1/x show gaps at their
              asymptotes instead of near-vertical connecting strokes.
            */}
            <Line
              connectNulls={false}
              dataKey="y"
              dot={false}
              isAnimationActive={false}
              stroke="currentColor"
              strokeWidth={2}
              type="monotone"
            />
          </LineChart>
        </ResponsiveContainer>
      </div>

      <dl className="flex flex-wrap gap-x-4 gap-y-1 text-muted-foreground text-xs">
        <div>
          <dt className="inline">roots: </dt>
          <dd className="inline">{plot.roots.length > 0 ? plot.roots.join(", ") : "none found"}</dd>
        </div>
        {plot.discontinuities.length > 0 ? (
          <div>
            <dt className="inline">discontinuities: </dt>
            <dd className="inline">{plot.discontinuities.join(", ")}</dd>
          </div>
        ) : null}
        {plot.undefinedCount > 0 ? (
          <div>
            <dt className="inline">undefined samples: </dt>
            <dd className="inline">{plot.undefinedCount}</dd>
          </div>
        ) : null}
      </dl>
    </figure>
  );
}
