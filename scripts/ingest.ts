/**
 * Read corpus/ -> chunk -> embed with Workers AI -> upsert to Vectorize.
 *
 *   npm run ingest
 *
 * Resumable: every chunk that lands is appended to ingest-log.jsonl straight
 * away, and a re-run skips anything already in that log. If it dies halfway
 * through a large corpus, run it again and it picks up where it stopped.
 *
 * The log is what makes a re-run cheap, and also what makes a *changed* corpus
 * a manual job: this script only ever adds. Replacing or deleting a document
 * leaves its vectors in the index, orphaned, and the log will skip a file whose
 * name it has seen before even if the contents changed. To rebuild from
 * scratch, delete the vectors and delete the log — see the README.
 *
 * Adapted from the reference pipeline at
 * https://github.com/HamadaFMahdi/gai-rag-skeleton
 */

import { appendFileSync, existsSync, readFileSync } from "node:fs";
import { readdir, readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { processPdfAsync } from "@firecrawl/pdf-inspector";
import { EMBED_MODEL, cloudflareCredentials } from "../agent/lib/document-search.js";
import { embed, upsert, waitForMutation, type VectorRecord } from "./vectorize.js";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const CORPUS = join(ROOT, "corpus");
const LOG = join(ROOT, "ingest-log.jsonl");

/**
 * 500 words with 50 of overlap. Documents shorter than one chunk stay whole,
 * which is why a 370-word file becomes a single vector covering every topic in
 * it — diluted, and it scores worse than a focused passage would.
 */
const CHUNK_WORDS = Number(process.env.CHUNK_WORDS ?? 500);
const OVERLAP_WORDS = Number(process.env.OVERLAP_WORDS ?? 50);

/** Embeddings per Workers AI call. */
const BATCH = 20;

/** Vectorize caps metadata at 10KiB per vector; this comfortably fits a chunk. */
const STORED_TEXT_LIMIT = 3000;

function chunk(text: string): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length <= CHUNK_WORDS) return [words.join(" ")];

  const out: string[] = [];
  const step = CHUNK_WORDS - OVERLAP_WORDS;
  for (let i = 0; i < words.length; i += step) {
    out.push(words.slice(i, i + CHUNK_WORDS).join(" "));
    if (i + CHUNK_WORDS >= words.length) break;
  }
  return out;
}

async function fileToText(path: string): Promise<string> {
  if (path.toLowerCase().endsWith(".pdf")) {
    // Parsed natively and handed back as markdown. Be aware that PDF extraction
    // flattens mathematical layout: fractions collapse, subscripts come loose,
    // table borders arrive as stray pipes. Prose survives; equations largely do
    // not. The agent is instructed to quote passages verbatim rather than tidy
    // them, so that damage stays visible instead of being smoothed into
    // plausible-looking mathematics.
    const result = await processPdfAsync(await readFile(path));
    return result.markdown ?? "";
  }
  return readFile(path, "utf8");
}

function alreadyIngested(): Set<string> {
  if (!existsSync(LOG)) return new Set();
  const ids = readFileSync(LOG, "utf8")
    .split("\n")
    .filter(Boolean)
    .map((line) => JSON.parse(line).id as string);
  return new Set(ids);
}

const { index } = cloudflareCredentials();
console.log(`index=${index} model=${EMBED_MODEL}`);

if (!existsSync(CORPUS)) {
  console.error(`No corpus/ directory at ${CORPUS}. Create it and add documents first.`);
  process.exit(1);
}

const done = alreadyIngested();
if (done.size > 0) console.log(`resuming: ${done.size} chunks already ingested`);

const files = (await readdir(CORPUS)).filter((name) => /\.(md|txt|pdf)$/i.test(name)).sort();

// The corpus README is documentation, not a document to search.
const documents = files.filter((name) => name.toLowerCase() !== "readme.md");

if (documents.length === 0) {
  console.error(
    "corpus/ has no .pdf, .md or .txt documents to ingest. See corpus/README.md for what to put there.",
  );
  process.exit(1);
}

let ingested = 0;
let skipped = 0;
let lastMutation = "";

for (const file of documents) {
  const started = Date.now();
  const text = await fileToText(join(CORPUS, file));
  const chunks = chunk(text);
  const wordCount = text.split(/\s+/).filter(Boolean).length;
  console.log(
    `${file}: ${wordCount} words -> ${chunks.length} chunks (${Date.now() - started}ms to text)`,
  );

  if (wordCount === 0) {
    console.warn("  no text extracted — a scanned PDF with no text layer would look like this");
    continue;
  }

  const pending = chunks
    .map((body, chunkIndex) => ({ body, chunkIndex, id: `${file}#${chunkIndex}` }))
    .filter((candidate) => {
      if (done.has(candidate.id)) {
        skipped += 1;
        return false;
      }
      return true;
    });

  for (let i = 0; i < pending.length; i += BATCH) {
    const batch = pending.slice(i, i + BATCH);

    const embedStarted = Date.now();
    const vectors = await embed(batch.map((c) => c.body));
    console.log(
      `  embedded ${batch.length} chunks in ${Date.now() - embedStarted}ms (dims=${vectors[0].length})`,
    );

    const records: VectorRecord[] = batch.map((candidate, j) => ({
      id: candidate.id,
      metadata: {
        chunkIndex: candidate.chunkIndex,
        source: file,
        text: candidate.body.slice(0, STORED_TEXT_LIMIT),
      },
      values: vectors[j],
    }));

    const upsertStarted = Date.now();
    const result = await upsert(records);
    lastMutation = result.mutationId;
    console.log(
      `  upserted ${records.length} -> mutationId=${result.mutationId} (${Date.now() - upsertStarted}ms)`,
    );

    // Flush one line per chunk immediately, so a crash costs one batch rather
    // than the whole run.
    for (const candidate of batch) {
      appendFileSync(
        LOG,
        `${JSON.stringify({
          at: new Date().toISOString(),
          chunkIndex: candidate.chunkIndex,
          id: candidate.id,
          source: file,
        })}\n`,
      );
    }
    ingested += batch.length;
  }
}

console.log(`done: ${ingested} chunks ingested, ${skipped} skipped (already logged)`);

if (ingested > 0 && lastMutation) {
  console.log("waiting for Vectorize to process the last mutation (usually 45-70s)...");
  await waitForMutation(lastMutation);
}
