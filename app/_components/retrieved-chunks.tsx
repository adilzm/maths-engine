"use client";

import { ChevronDownIcon, FileTextIcon } from "lucide-react";
import { useState } from "react";
import { cn } from "@/lib/utils";

type RetrievedChunk = {
  readonly id: string;
  readonly score: number;
  readonly source: string;
  readonly chunkIndex: number;
  readonly text: string;
};

export type SearchOutput = {
  readonly question: string;
  readonly source?: string;
  readonly chunks: readonly RetrievedChunk[];
  readonly topScore: number | null;
  readonly belowFloor: boolean;
  readonly duplicatesCollapsed: number;
};

/**
 * Narrow an untyped tool output to a search payload. The stream carries tool
 * results as `unknown`, so nothing here trusts the shape.
 */
export function asSearchOutput(output: unknown): SearchOutput | null {
  if (typeof output !== "object" || output === null) return null;
  const candidate = output as Record<string, unknown>;
  if (typeof candidate.question !== "string") return null;
  if (!Array.isArray(candidate.chunks)) return null;
  if (typeof candidate.belowFloor !== "boolean") return null;
  return candidate as unknown as SearchOutput;
}

/** How much of a passage to show before it needs expanding. */
const COLLAPSED_LENGTH = 260;

/**
 * The scores are shown because a human can weigh them and the model cannot.
 * They are not confidences: on this corpus an off-topic question still scores
 * around 0.46-0.49, and a passage about the right topic that does not contain
 * the answer scores 0.73. So the number tells the reader how close the match
 * was, not whether the answer is in there.
 */
function scoreTone(score: number): string {
  if (score >= 0.75) return "text-foreground";
  if (score >= 0.62) return "text-muted-foreground";
  return "text-muted-foreground/60";
}

function Passage({ chunk }: { readonly chunk: RetrievedChunk }) {
  const [expanded, setExpanded] = useState(false);
  const oneLine = chunk.text.replace(/\s+/g, " ").trim();
  const needsExpanding = oneLine.length > COLLAPSED_LENGTH;
  const shown = expanded || !needsExpanding ? oneLine : `${oneLine.slice(0, COLLAPSED_LENGTH)}…`;

  return (
    <li className="rounded-md border border-border/60 bg-muted/30 px-3 py-2">
      <div className="flex items-baseline justify-between gap-3">
        <span className="flex min-w-0 items-baseline gap-1.5 font-medium text-xs">
          <FileTextIcon className="size-3 shrink-0 self-center text-muted-foreground" />
          <span className="truncate">{chunk.source}</span>
          <span className="shrink-0 text-muted-foreground">chunk {chunk.chunkIndex}</span>
        </span>
        <span className={cn("shrink-0 font-mono text-xs tabular-nums", scoreTone(chunk.score))}>
          {chunk.score.toFixed(4)}
        </span>
      </div>

      {/*
        `whitespace-pre-wrap` and no prose styling on purpose. These passages are
        extracted from PDFs and the notation is frequently mangled; rendering it
        as-is keeps the damage visible instead of dressing it up as typeset maths.
      */}
      <p className="mt-1.5 whitespace-pre-wrap break-words font-mono text-[11px] text-muted-foreground leading-relaxed">
        {shown}
      </p>

      {needsExpanding ? (
        <button
          className="mt-1 text-[11px] text-muted-foreground underline decoration-dotted hover:text-foreground"
          onClick={() => setExpanded((value) => !value)}
          type="button"
        >
          {expanded ? "Show less" : "Show full passage"}
        </button>
      ) : null}
    </li>
  );
}

export function RetrievedChunks({ output }: { readonly output: SearchOutput }) {
  const [open, setOpen] = useState(false);

  const found = output.chunks.length;
  const summary =
    found === 0
      ? "No passages found"
      : output.belowFloor
        ? `${found} passage${found === 1 ? "" : "s"}, none above the relevance floor`
        : `${found} passage${found === 1 ? "" : "s"} retrieved`;

  return (
    <div className="my-3 w-full overflow-hidden rounded-lg border border-border">
      <button
        aria-expanded={open}
        className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-muted/50"
        onClick={() => setOpen((value) => !value)}
        type="button"
      >
        <ChevronDownIcon
          className={cn("size-4 shrink-0 text-muted-foreground transition-transform", open && "rotate-180")}
        />
        <span className="min-w-0 flex-1 truncate">
          <span className="text-muted-foreground">searched documents:</span>{" "}
          <span className="font-medium">{output.question}</span>
        </span>
        <span className="shrink-0 text-muted-foreground text-xs">
          {output.topScore === null ? summary : `${summary} · top ${output.topScore.toFixed(2)}`}
        </span>
      </button>

      {open ? (
        <div className="border-border/60 border-t px-3 py-2.5">
          {output.source ? (
            <p className="mb-2 text-muted-foreground text-xs">
              Filtered to <span className="font-medium">{output.source}</span>
            </p>
          ) : null}

          {output.belowFloor && found > 0 ? (
            <p className="mb-2 text-muted-foreground text-xs">
              Every passage scored below the 0.62 relevance floor measured for this corpus, so the
              agent was told the documents do not cover this and not to quote them.
            </p>
          ) : null}

          {found === 0 ? (
            <p className="text-muted-foreground text-xs">
              The index returned nothing for this question.
            </p>
          ) : (
            <ul className="flex flex-col gap-2">
              {output.chunks.map((chunk) => (
                <Passage chunk={chunk} key={chunk.id} />
              ))}
            </ul>
          )}

          {output.duplicatesCollapsed > 0 ? (
            <p className="mt-2 text-muted-foreground text-xs">
              {output.duplicatesCollapsed} near-duplicate passage
              {output.duplicatesCollapsed === 1 ? "" : "s"} collapsed. Every mark scheme repeats the
              same General Marking Guidance page, which would otherwise fill each slot with the
              same text.
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
