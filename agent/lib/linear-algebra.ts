import { all, create } from "mathjs";
import { MathInputError } from "#lib/safe-math.js";

/**
 * Linear algebra over math.js. Separate from the expression evaluator in
 * safe-math: that one is hardened for untrusted *expressions* and deliberately
 * refuses matrices, whereas this takes numbers the caller has already parsed
 * into arrays, so there is no expression language involved and nothing to
 * escape from.
 */
const math = create(all);

/** Matrices bigger than this are refused: eigenvalue work is superlinear. */
const MAX_DIMENSION = 10;

export const MATRIX_OPERATIONS = [
  "determinant",
  "inverse",
  "eigenvalues",
  "multiply",
  "transpose",
  "solve",
] as const;

export type MatrixOperation = (typeof MATRIX_OPERATIONS)[number];

export type MatrixResult = {
  readonly operation: MatrixOperation;
  readonly value?: number;
  readonly matrix?: number[][];
  readonly vector?: number[];
  readonly values?: number[];
  readonly note?: string;
};

function assertMatrix(name: string, rows: readonly (readonly number[])[] | undefined): number[][] {
  if (rows === undefined) {
    throw new MathInputError(
      name === "b"
        ? "This operation needs a second matrix 'b'."
        : `Matrix ${name} is missing.`,
    );
  }

  if (rows.length === 0) {
    throw new MathInputError(`Matrix ${name} is empty.`);
  }

  const width = rows[0]?.length ?? 0;
  if (width === 0) {
    throw new MathInputError(`Matrix ${name} has an empty row.`);
  }

  if (rows.length > MAX_DIMENSION || width > MAX_DIMENSION) {
    throw new MathInputError(
      `Matrix ${name} is larger than ${MAX_DIMENSION}x${MAX_DIMENSION}, which is this tool's limit.`,
    );
  }

  for (const row of rows) {
    if (row.length !== width) {
      throw new MathInputError(`Matrix ${name} is not rectangular: rows must all be the same length.`);
    }
    for (const entry of row) {
      if (typeof entry !== "number" || !Number.isFinite(entry)) {
        throw new MathInputError(`Matrix ${name} must contain finite numbers only.`);
      }
    }
  }

  return rows.map((row) => [...row]);
}

function assertSquare(name: string, rows: number[][]): void {
  if (rows.length !== rows[0]?.length) {
    throw new MathInputError(`Matrix ${name} must be square for this operation.`);
  }
}

/** Trim floating-point noise so 3.0000000000000004 reads as 3. */
function tidy(value: number): number {
  return Number(value.toPrecision(12));
}

const tidyMatrix = (rows: number[][]): number[][] => rows.map((row) => row.map(tidy));

export function runMatrixOperation(args: {
  readonly operation: MatrixOperation;
  readonly a: readonly (readonly number[])[];
  readonly b?: readonly (readonly number[])[];
  readonly vector?: readonly number[];
}): MatrixResult {
  const { operation, vector } = args;
  const a = assertMatrix("a", args.a);

  switch (operation) {
    case "determinant": {
      assertSquare("a", a);
      return { operation, value: tidy(math.det(a)) };
    }

    case "inverse": {
      assertSquare("a", a);
      // math.js throws "determinant is zero" for a singular matrix. Letting
      // that surface is right: there is no inverse to report.
      return { operation, matrix: tidyMatrix(math.inv(a) as number[][]) };
    }

    case "transpose":
      return { operation, matrix: tidyMatrix(math.transpose(a) as number[][]) };

    case "multiply": {
      const b = assertMatrix("b", args.b);
      return { operation, matrix: tidyMatrix(math.multiply(a, b) as number[][]) };
    }

    case "solve": {
      assertSquare("a", a);
      if (!vector || vector.length === 0) {
        throw new MathInputError("Solving a system needs a right-hand side 'vector'.");
      }
      if (vector.length !== a.length) {
        throw new MathInputError(
          `The vector has ${vector.length} entries but the matrix has ${a.length} rows.`,
        );
      }

      // lusolve does NOT reject a singular matrix — it returns a value anyway.
      // A singular system has no unique solution, so returning that value would
      // be a confident wrong answer. Check the determinant first.
      if (tidy(math.det(a)) === 0) {
        throw new MathInputError(
          "This system has a singular matrix, so it has no unique solution — " +
            "either no solutions or infinitely many.",
        );
      }

      const solved = math.lusolve(a, [...vector]) as number[][];
      return { operation, vector: solved.map((row) => tidy(row[0] ?? 0)) };
    }

    case "eigenvalues": {
      assertSquare("a", a);
      const { values } = math.eigs(a) as { values: number[] };
      return {
        note:
          "These eigenvalues come from a numerical routine, so they are accurate " +
          "approximations rather than exact values. For an exact result, solve the " +
          "characteristic polynomial with the symbolic tool.",
        operation,
        values: [...values].map(tidy),
      };
    }
  }
}
