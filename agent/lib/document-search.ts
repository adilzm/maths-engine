/**
 * Retrieval over the Cloudflare Vectorize index that scripts/ingest.ts builds.
 * Adapted from the reference pipeline at
 * https://github.com/HamadaFMahdi/gai-rag-skeleton
 *
 * Two things must match the ingest side exactly, or retrieval silently returns
 * nonsense rather than failing: the embedding model, since a different model
 * produces vectors in a different space, and the 768 dimensions the index was
 * created with.
 *
 * No SDK, no Worker - just fetch, same as the reference.
 */

/** Must match the model the ingest script embedded the corpus with. */
export const EMBED_MODEL = "@cf/baai/bge-base-en-v1.5"; // 768 dims

/**
 * Below this, treat the corpus as having nothing relevant.
 *
 * Measured on this corpus (Edexcel mark schemes plus the specification), not
 * inherited from anywhere: a non-maths question ("what is the capital of
 * France") tops out at 0.4874, while genuinely relevant hits land at 0.72-0.82.
 * Nothing has been observed in between, so 0.62 sits in an empty gap rather
 * than on a boundary.
 *
 * It separates "about maths at all" from "not about maths". It does NOT tell
 * you the answer is in the chunk: a question about the formula booklet scored
 * 0.7292 against a chunk that did not contain the formulas. Clearing the floor
 * means the passages are worth reading, not that they answer the question.
 */
export const RELEVANCE_FLOOR = 0.62;

/** Over-fetch, because collapsing near-duplicates throws a lot away. */
const FETCH_K = 30;

export class DocumentSearchError extends Error {}

export type RetrievedChunk = {
  readonly id: string;
  readonly score: number;
  readonly source: string;
  readonly chunkIndex: number;
  readonly text: string;
};

export type SearchResult = {
  readonly question: string;
  readonly source?: string;
  readonly chunks: readonly RetrievedChunk[];
  readonly topScore: number | null;
  /** True when even the best match is below RELEVANCE_FLOOR. */
  readonly belowFloor: boolean;
  /** Near-duplicates dropped from the results the caller would have seen. */
  readonly duplicatesCollapsed: number;
};

/**
 * Credentials are read per call rather than at module load.
 *
 * The reference script throws at import time when they are missing, which is
 * right for a CLI. Here the module is imported while eve builds the agent, so
 * an import-time throw would take down the whole agent - including the four
 * maths tools that need no Cloudflare access - instead of failing this one tool.
 */
export function cloudflareCredentials() {
  const accountId = process.env.CF_ACCOUNT_ID;
  const apiToken = process.env.CF_API_TOKEN;
  const index = process.env.CF_VECTORIZE_INDEX;

  const missing = [
    accountId ? null : "CF_ACCOUNT_ID",
    apiToken ? null : "CF_API_TOKEN",
    index ? null : "CF_VECTORIZE_INDEX",
  ].filter((name): name is string => name !== null);

  if (missing.length > 0) {
    throw new DocumentSearchError(
      `Document search is not configured: ${missing.join(", ")} missing from the environment.`,
    );
  }

  return {
    apiToken: apiToken as string,
    base: `https://api.cloudflare.com/client/v4/accounts/${accountId}`,
    index: index as string,
  };
}

/** Embed one string. Returns the 768-float vector. */
async function embedQuestion(question: string): Promise<number[]> {
  const { apiToken, base } = cloudflareCredentials();

  const res = await fetch(`${base}/ai/run/${EMBED_MODEL}`, {
    body: JSON.stringify({ text: [question] }),
    headers: { Authorization: `Bearer ${apiToken}`, "Content-Type": "application/json" },
    method: "POST",
  });
  const json = (await res.json()) as {
    success?: boolean;
    errors?: unknown;
    result?: { data?: number[][] };
  };

  if (!res.ok || json.success !== true) {
    throw new DocumentSearchError(
      `Workers AI ${res.status}: ${JSON.stringify(json.errors ?? json)}`,
    );
  }

  const vector = json.result?.data?.[0];
  if (!Array.isArray(vector)) {
    throw new DocumentSearchError("Workers AI returned no embedding for the question.");
  }
  return vector;
}

type RawMatch = {
  readonly id: string;
  readonly score: number;
  readonly metadata?: Record<string, unknown>;
};

/**
 * returnMetadata must be the string "all", not true. Leave it out and matches
 * come back with ids and scores but no text, which is the one thing needed here.
 *
 * filter narrows by metadata before ranking. It works only on a property that
 * has a metadata index, and such an index applies only to vectors upserted
 * after it was created - both of which fail by returning zero matches rather
 * than by erroring.
 */
async function queryIndex(
  vector: number[],
  filter?: Record<string, unknown>,
): Promise<readonly RetrievedChunk[]> {
  const { apiToken, base, index } = cloudflareCredentials();

  const res = await fetch(`${base}/vectorize/v2/indexes/${index}/query`, {
    body: JSON.stringify({
      topK: FETCH_K,
      returnMetadata: "all",
      vector,
      ...(filter ? { filter } : {}),
    }),
    headers: { Authorization: `Bearer ${apiToken}`, "Content-Type": "application/json" },
    method: "POST",
  });
  const json = (await res.json()) as {
    success?: boolean;
    errors?: unknown;
    result?: { matches?: readonly RawMatch[] };
  };

  if (!res.ok || json.success !== true) {
    throw new DocumentSearchError(
      `Vectorize query ${res.status}: ${JSON.stringify(json.errors ?? json)}`,
    );
  }

  return (json.result?.matches ?? []).map((match) => ({
    chunkIndex: Number(match.metadata?.chunkIndex ?? -1),
    id: match.id,
    score: match.score,
    source: String(match.metadata?.source ?? "unknown"),
    text: String(match.metadata?.text ?? ""),
  }));
}

/**
 * Collapse near-duplicate TEXT, not duplicate sources.
 *
 * Every mark scheme opens with the same General Marking Guidance page, so a
 * question about marking returns five near-identical copies of it from five
 * different papers - one chunk of information filling every slot. Keying on the
 * source filename does not help: each copy comes from a different file.
 *
 * Compared by word-shingle CONTAINMENT rather than Jaccard, because the copies
 * are offset from each other: chunk boundaries fall at different points in each
 * paper, so two chunks that are 66% the same text score only 0.48 by Jaccard
 * while containment reports 0.66. Measured here, copies of the guidance page sit
 * at 0.56-0.92 containment and genuinely different content at 0.28, so 0.5
 * falls in the gap.
 *
 * Crude, but needs no model and no network.
 */
export const DUPLICATE_THRESHOLD = 0.5;

const SHINGLE_LENGTH = 4;

export function shingles(text: string): Set<string> {
  const words = text
    .toLowerCase()
    .replace(/[^a-z0-9 ]+/g, " ")
    .split(/\s+/)
    .filter(Boolean);

  const out = new Set<string>();
  for (let i = 0; i + SHINGLE_LENGTH <= words.length; i += 1) {
    out.add(words.slice(i, i + SHINGLE_LENGTH).join(" "));
  }
  return out;
}

/** Fraction of the smaller set that also appears in the larger one. */
export function containment(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let shared = 0;
  for (const shingle of a) if (b.has(shingle)) shared += 1;
  return shared / Math.min(a.size, b.size);
}

/**
 * Matches arrive sorted by score, so the first copy seen is the best-scoring
 * one and is the one kept.
 */
export function collapseDuplicates(
  matches: readonly RetrievedChunk[],
  limit: number,
): { readonly kept: RetrievedChunk[]; readonly dropped: number } {
  const kept: RetrievedChunk[] = [];
  const keptShingles: Set<string>[] = [];
  let dropped = 0;

  for (const match of matches) {
    const sh = shingles(match.text);
    if (keptShingles.some((k) => containment(sh, k) >= DUPLICATE_THRESHOLD)) {
      // Only count duplicates that would have been returned, so the number
      // refers to results the caller would otherwise have seen.
      if (kept.length < limit) dropped += 1;
      continue;
    }
    kept.push(match);
    keptShingles.push(sh);
  }

  return { dropped, kept };
}

export async function searchDocuments({
  question,
  source,
  topK,
}: {
  readonly question: string;
  readonly source?: string;
  readonly topK: number;
}): Promise<SearchResult> {
  const trimmed = question.trim();
  if (trimmed.length === 0) {
    throw new DocumentSearchError("The search question is empty.");
  }

  const vector = await embedQuestion(trimmed);
  const matches = await queryIndex(vector, source ? { source } : undefined);
  const { dropped, kept } = collapseDuplicates(matches, topK);
  const topScore = matches.length > 0 ? matches[0].score : null;

  return {
    belowFloor: topScore === null || topScore < RELEVANCE_FLOOR,
    chunks: kept.slice(0, topK),
    duplicatesCollapsed: dropped,
    question: trimmed,
    source,
    topScore,
  };
}
