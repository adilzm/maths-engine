/**
 * Create the Vectorize index this project searches, once.
 *
 *   npm run create-index
 *
 * Two properties are fixed at creation and cannot be changed afterwards, so
 * getting them wrong means deleting the index and starting again: 768
 * dimensions, because that is what the embedding model produces, and the cosine
 * metric.
 *
 * The metadata index is created here too, deliberately. It is what makes the
 * search tool's per-file filter work, and it only applies to vectors upserted
 * AFTER it exists — so creating it before the first ingest is the difference
 * between a working filter and one that silently returns nothing.
 */

import { cloudflareCredentials } from "../agent/lib/document-search.js";
import {
  createIndex,
  createMetadataIndex,
  DIMENSIONS,
  FILTERABLE_PROPERTY,
  listMetadataIndexes,
  METRIC,
} from "./vectorize.js";

const { index } = cloudflareCredentials();

console.log(`creating index "${index}" (${DIMENSIONS} dimensions, ${METRIC})`);

try {
  await createIndex(index, "Corpus for the Maths Engine's search_documents tool");
  console.log("  index created");
} catch (error) {
  const message = error instanceof Error ? error.message : String(error);
  // Cloudflare reports this as code 3002 / duplicate_name, not "already exists".
  if (/duplicate_name|3002|already exists/i.test(message)) {
    console.log("  index already exists — leaving it alone");
  } else if (/410/.test(message)) {
    // Documented Cloudflare behaviour: recreating a just-deleted index by the
    // same name fails for roughly fifteen seconds.
    console.error("  Cloudflare returned 410. If you just deleted this index, wait ~15s and retry.");
    process.exit(1);
  } else {
    throw error;
  }
}

const existing = await listMetadataIndexes();
if (existing.some((entry) => entry.propertyName === FILTERABLE_PROPERTY)) {
  console.log(`  metadata index on "${FILTERABLE_PROPERTY}" already present`);
} else {
  await createMetadataIndex(FILTERABLE_PROPERTY);
  console.log(`  metadata index on "${FILTERABLE_PROPERTY}" requested`);
  // It is applied as a mutation, so it takes a few seconds to appear.
  for (let attempt = 0; attempt < 12; attempt += 1) {
    await new Promise((resolve) => setTimeout(resolve, 5000));
    const now = await listMetadataIndexes();
    if (now.some((entry) => entry.propertyName === FILTERABLE_PROPERTY)) {
      console.log("  metadata index live");
      break;
    }
  }
}

console.log("\nNext: put documents in corpus/ (see corpus/README.md), then `npm run ingest`.");
