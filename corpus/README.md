# corpus/

Put your own documents here, then run `npm run ingest`.

**Nothing in this folder is committed except this file.** The documents this
project was built against are Pearson Edexcel exam materials, which are
copyrighted — they are not redistributed here, and `.gitignore` is set up so
that dropping them in cannot commit them by accident. Get your own copies from
the awarding body.

## What to get

The agent is built for **Edexcel A-level Mathematics (9MA0)**, and the tool
descriptions and instructions refer to mark schemes and a specification. Both are
free to download from Pearson's qualification pages.

**The specification** — one PDF, and the most useful single document in the
corpus. It is written in clear prose ("Understand, use and derive the formulae
for constant acceleration…"), which is exactly what embedding-based search
retrieves well.

**Mark schemes** — the `Examiner mark scheme` PDF for each past paper. Ten or so
is a reasonable corpus; each is roughly 8,000–18,000 words and becomes 20–40
chunks. Take whole years where you can, Paper 1 and Paper 2 together.

Both are published under **Teaching and learning materials** / **Exam materials**
on the Pearson qualification page for A-level Mathematics.

A different syllabus works fine mechanically — nothing in the pipeline is
Edexcel-specific — but `agent/instructions.md` names Edexcel mark schemes and a
specification, so change that text if you point it somewhere else.

## What works badly, and why

Worth knowing before you choose documents, because it is a property of the
approach rather than a bug:

**A formula booklet is close to useless here.** It was tried and removed. Once
extracted from PDF it is almost entirely symbols and table fragments with no
English prose, and the embedding model maps *meaning in text*. Its vectors carry
almost no signal, so it loses every query to the specification — even a query
that names it explicitly. Reference tables want lookup, not semantic search.

**Mark schemes retrieve examiner commentary, not working.** The prose about how
marks are awarded survives extraction intact; the algebra does not. So the tool
answers "how is this marked" and "what does the spec require" well, and "show me
the working" poorly. That is why the agent derives working with `symbolic` and
`calculate` instead.

**Scanned PDFs with no text layer produce nothing.** Ingest reports `0 words` for
those. If you see that, the file needs OCR before it is worth ingesting.

## File types

`.pdf`, `.md` and `.txt`. This file is skipped.

## Chunking

500 words with 50 of overlap, adjustable with `CHUNK_WORDS` and `OVERLAP_WORDS`.
A document shorter than one chunk stays whole, which dilutes it — one vector
ends up representing every topic in the file, and it scores worse than a focused
passage. Short documents are worth merging rather than ingesting separately.

## Changing the corpus later

`npm run ingest` only ever **adds**. It has no concept of a document being
removed or replaced:

- Deleting a file leaves its vectors in the index, so searches can still return
  passages from a document you no longer have.
- Replacing a file while keeping its name changes nothing, because
  `ingest-log.jsonl` has already recorded those chunk ids as done.

To rebuild cleanly, delete the vectors from the index and delete
`ingest-log.jsonl`, then ingest again. The README at the repo root has the detail.
