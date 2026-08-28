/**
 * Search the corpus from the command line, without involving the model.
 *
 *   npm run query "how are method marks awarded"
 *   npm run query "vectors" -- --source="2024 P2.pdf"
 *
 * Useful because it costs no model requests: it exercises the same retrieval
 * path the agent's search_documents tool uses — embedding, ranking, the
 * near-duplicate collapse and the relevance floor — against Cloudflare only. Use
 * it to check the corpus is ingested and behaving before spending model quota on
 * an end-to-end conversation.
 */

import { RELEVANCE_FLOOR, searchDocuments } from "../agent/lib/document-search.js";

const args = process.argv.slice(2);
const flags = args.filter((arg) => arg.startsWith("--"));
const question = args.filter((arg) => !arg.startsWith("--")).join(" ");

const sourceFlag = flags.find((flag) => flag.startsWith("--source="));
const source = sourceFlag?.slice("--source=".length).replace(/^["']|["']$/g, "");

if (!question) {
  console.error('usage: npm run query "your question" -- [--source="2024 P2.pdf"]');
  process.exit(1);
}

const started = Date.now();
const result = await searchDocuments({ question, source, topK: 5 });
const elapsed = Date.now() - started;

console.log(`\nQ: ${question}   (${elapsed}ms)`);
if (source) console.log(`filtered to source: ${source}`);

if (result.chunks.length === 0) {
  console.log(
    source
      ? `no matches — is "${source}" a filename in corpus/, and has it been ingested?`
      : "no matches at all — is the index empty, or still catching up after an ingest?",
  );
  process.exit(0);
}

console.log(`top score ${result.topScore?.toFixed(4)}`);

if (result.belowFloor) {
  console.log(
    `\n  NOTHING RELEVANT: below the ${RELEVANCE_FLOOR} floor for this corpus.` +
      "\n  The agent is told the documents do not cover this and not to quote them.",
  );
}

for (const chunk of result.chunks) {
  const snippet = chunk.text.replace(/\s+/g, " ").slice(0, 220);
  console.log(`\n  ${chunk.score.toFixed(4)}  ${chunk.source}#${chunk.chunkIndex}`);
  console.log(`    ${snippet}...`);
}

if (result.duplicatesCollapsed > 0) {
  const plural = result.duplicatesCollapsed === 1 ? "" : "s";
  console.log(
    `\n  (${result.duplicatesCollapsed} near-duplicate passage${plural} collapsed — every mark ` +
      "scheme repeats the same General Marking Guidance page)",
  );
}
