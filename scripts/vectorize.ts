/**
 * Cloudflare calls the corpus scripts need: creating the index, embedding
 * batches, upserting, and waiting for the index to catch up.
 *
 * The query side lives in `agent/lib/document-search.ts`, and this module
 * imports `EMBED_MODEL` and the credential handling from there rather than
 * redeclaring them. That matters more than it looks: if ingest and query ever
 * used different embedding models, the question would land in a different
 * vector space from the corpus and every search would return confident nonsense
 * without erroring. One definition means that cannot drift.
 *
 * Adapted from the reference pipeline at
 * https://github.com/HamadaFMahdi/gai-rag-skeleton
 */

import { cloudflareCredentials, EMBED_MODEL } from "../agent/lib/document-search.js";

/** Vectorize was created with this, and it cannot be changed afterwards. */
export const DIMENSIONS = 768;
export const METRIC = "cosine";

/** The metadata property the search tool filters on. */
export const FILTERABLE_PROPERTY = "source";

export type VectorRecord = {
  readonly id: string;
  readonly values: number[];
  readonly metadata: Record<string, string | number>;
};

function headers() {
  const { apiToken } = cloudflareCredentials();
  return { Authorization: `Bearer ${apiToken}`, "Content-Type": "application/json" };
}

/** The caller names the shape it expects; the envelope is always the same. */
async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const { base } = cloudflareCredentials();
  const res = await fetch(`${base}${path}`, { headers: headers(), ...init });
  const json = (await res.json()) as { success?: boolean; errors?: unknown; result?: T };
  if (!res.ok || json.success !== true) {
    throw new Error(`Cloudflare ${res.status} on ${path}: ${JSON.stringify(json.errors ?? json)}`);
  }
  if (json.result === undefined) {
    throw new Error(`Cloudflare returned success with no result for ${path}`);
  }
  return json.result;
}

/** Embed a batch of strings. Returns one vector per input, in order. */
export async function embed(texts: string[]): Promise<number[][]> {
  const result = await call<{ data: number[][] }>(`/ai/run/${EMBED_MODEL}`, {
    body: JSON.stringify({ text: texts }),
    method: "POST",
  });
  return result.data;
}

/**
 * Upsert vectors. The body is NDJSON — one JSON object per line, no wrapping
 * array and no commas. A normal JSON array is rejected, and it is the easiest
 * mistake to make here.
 */
export async function upsert(records: readonly VectorRecord[]): Promise<{ mutationId: string }> {
  const { apiToken, base, index } = cloudflareCredentials();
  const res = await fetch(`${base}/vectorize/v2/indexes/${index}/upsert`, {
    body: records.map((r) => JSON.stringify(r)).join("\n"),
    headers: { Authorization: `Bearer ${apiToken}`, "Content-Type": "application/x-ndjson" },
    method: "POST",
  });
  const json = (await res.json()) as {
    success?: boolean;
    errors?: unknown;
    result?: { mutationId: string };
  };
  if (!res.ok || json.success !== true || !json.result) {
    throw new Error(`Vectorize upsert ${res.status}: ${JSON.stringify(json.errors ?? json)}`);
  }
  return json.result;
}

export async function info(): Promise<{
  dimensions: number;
  vectorCount: number;
  processedUpToMutation: string | null;
}> {
  const { index } = cloudflareCredentials();
  return call<{
    dimensions: number;
    vectorCount: number;
    processedUpToMutation: string | null;
  }>(`/vectorize/v2/indexes/${index}/info`);
}

/**
 * Vectorize is eventually consistent, and it misleads while catching up:
 * upserted vectors become queryable a few at a time, so a query run too early
 * answers confidently from a half-populated index. Poll until the mutation we
 * care about has been processed rather than sleeping for a fixed time.
 */
export async function waitForMutation(mutationId: string, timeoutMs = 180_000): Promise<boolean> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const current = await info();
    if (current.processedUpToMutation === mutationId) {
      const seconds = Math.round((Date.now() - start) / 1000);
      console.log(`index caught up after ${seconds}s (${current.vectorCount} vectors)`);
      return true;
    }
    await new Promise((resolve) => setTimeout(resolve, 5000));
  }
  console.warn(`index did not report mutation ${mutationId} within ${timeoutMs / 1000}s`);
  return false;
}

export async function createIndex(name: string, description: string) {
  return call<unknown>("/vectorize/v2/indexes", {
    body: JSON.stringify({ config: { dimensions: DIMENSIONS, metric: METRIC }, description, name }),
    method: "POST",
  });
}

/**
 * Without this, the search tool's per-file filter silently matches nothing.
 * And a metadata index only applies to vectors upserted AFTER it exists, so it
 * has to be created before ingesting — hence doing it here rather than leaving
 * it as a step someone discovers later.
 */
export async function createMetadataIndex(property: string) {
  const { index } = cloudflareCredentials();
  return call<unknown>(`/vectorize/v2/indexes/${index}/metadata_index/create`, {
    body: JSON.stringify({ indexType: "string", propertyName: property }),
    method: "POST",
  });
}

export async function listMetadataIndexes(): Promise<{ propertyName: string }[]> {
  const { index } = cloudflareCredentials();
  const result = await call<{ metadataIndexes?: { propertyName: string }[] }>(
    `/vectorize/v2/indexes/${index}/metadata_index/list`,
  );
  return result.metadataIndexes ?? [];
}
