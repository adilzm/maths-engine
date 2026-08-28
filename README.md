# Maths Engine

A maths tutor that explains method in prose but never performs arithmetic itself. Every number it states comes from a tool call including trivial ones, so it calls a calculator to find out what `2 + 2` is. Because the numbers are borrowed from tools rather than recalled, the tools' limits are the agent's limits, and the agent is instructed to name a gap rather than improvise a value.

It also searches a corpus of real exam material — Edexcel A-level mark schemes and the subject specification — and quotes passages with the filename they came from. Retrieved text is quoted rather than paraphrased, and a number inside a passage is never restated as a result, because it answers that paper's question rather than the student's.

Built with [eve](https://eve.dev), the AI SDK, Next.js and AI Elements. The model is Gemini, called directly through `@ai-sdk/google`. Retrieval runs on Cloudflare — Workers AI for embeddings, Vectorize for the index — and the pipeline that built that index is a separate project.

## Screenshots

The premise, in one exchange. Asked what `2 + 2` is, the agent calls `calculate` rather than answering from memory: the tool row is part of the transcript, so a student can see where the number came from:

![Asked "What is 2 + 2?", the agent calls the calculate tool and then answers 4](docs/screenshots/two-plus-two.png)

Explaining the method, with the mathematics typeset rather than left as raw LaTeX:

![The agent explaining the product rule, with typeset mathematics](docs/screenshots/product-rule.png)

The graph the `plot_function` tool produces. The root is marked on the curve, and the caption below the axes lists the features the sampler actually reported, which are the only features the agent is given to describe:

![A plotted derivative with its root marked and reported features listed](docs/screenshots/derivative-plot.png)

The root shown, `0.606517`, is where `x(2 ln x + 1) = 0`, i.e. `e^-0.5`. It is interpolated between samples, so it is approximate by design; an exact value would come from `symbolic`.

These three were captured before the switch to Gemini and before `search_documents` existed, so there is no shot of a retrieval result yet. What they show is unchanged.

## The five tools

The agent has no other capabilities. Tool names come from their filenames under `agent/tools/`.

### `calculate`

Numeric evaluation of a single expression. Uses [math.js](https://mathjs.org) with its documented hardening applied: `import`, `createUnit`, `reviver`, `evaluate`, `parse`, `simplify`, `derivative` and `resolve` are all disabled inside the expression language, statement chaining (`;`) is rejected, input is length-capped, and every call gets a fresh empty scope. There is no `eval` of user input.

| | |
|---|---|
| **In** | `expression`- one expression, 1–500 chars (e.g. `2 + 2`, `sqrt(17)`, `sin(pi/6)`) |
| **Out** | `expression`, `value` (number), `formatted` (string) |

Returns finite real numbers only. Matrices, complex numbers, units, booleans, `NaN` and infinities are deliberately refused with a message naming what came back instead.

### `symbolic`

Algebra and calculus on an expression, returning an expression rather than a number. Uses [nerdamer-prime](https://www.npmjs.com/package/nerdamer-prime).

| | |
|---|---|
| **In** | `operation` - one of `simplify`, `expand`, `factor`, `solve`, `differentiate`, `integrate`, `limit`<br>`expression` - 1–300 chars (for `solve`, an equation like `x^2 - 4 = 0`)<br>`variable` - defaults to `x`<br>`point` - required for `limit`; must be a number, `Infinity` or `-Infinity` |
| **Out** | `operation`, `input`, `result` (expression string), `latex`, `unevaluated` (boolean), `note` (optional) |

`unevaluated` is the honesty mechanism: nerdamer sometimes returns a limit or integral with the operator still present, meaning it gave up. The tool detects that and sets the flag, so an unresolved expression is never quoted as an answer.

Summations, products and definite integrals (`sum`, `product`, `defint`) are rejected - their cost is set by a bound inside the expression, which the length cap cannot constrain.

### `plot_function`

Samples a function of `x` over a range. The UI draws it with Recharts.

| | |
|---|---|
| **In** | `expression` — a function of `x`, 1–300 chars<br>`xMin`, `xMax` — range edges<br>`samples` — 25–2000, default 400<br>`label` — optional caption |
| **Out (to the UI)** | `points` (`{x, y}[]`, with `y: null` at undefined samples), `xMin`, `xMax`, `yMin`, `yMax`, `roots`, `discontinuities`, `definedCount`, `undefinedCount`, `label` |
| **Out (to the model)** | A prose summary only: the y-range, roots, discontinuities and sample counts |

The split matters. The model never receives the coordinate array, so it cannot read a value off a sample and present it as a computed result. It can only describe features the sampler reported, which is why it is instructed not to describe the curve's shape or invent turning points.

Roots are interpolated between samples and therefore approximate; the tool says so in its own output. Exact roots come from `symbolic`.

### `number_theory`

Integer facts, implemented directly (trial division, prime factorisation, divisor enumeration, Euclid's algorithm) rather than pulled from a library, so the bounds are explicit. Inputs are capped at 2^42.

| | |
|---|---|
| **In** | `operation` — one of `isPrime`, `factorise`, `divisors`, `hcf`, `lcm`<br>`n` — the integer<br>`b` — second integer, required for `hcf` and `lcm` |
| **Out** | Varies by operation: `isPrime` (boolean); `factors` as prime/exponent pairs plus a `formatted` string; `divisors` plus `count`; `hcf`; `lcm` |

Primality is deterministic trial division, not a probabilistic test — Carmichael numbers come back composite.

### `search_documents`

Retrieval over a Cloudflare Vectorize index of real exam material — Edexcel
A-level mark schemes and the subject specification. The index is built by
`scripts/ingest.ts` in this repo, adapted from the reference pipeline at
[HamadaFMahdi/gai-rag-skeleton](https://github.com/HamadaFMahdi/gai-rag-skeleton).
See **Setting up document search** below; no documents are committed here.

| | |
|---|---|
| **In** | `question` — natural language, 1–300 chars<br>`source` — optional exact filename to search within, e.g. `2024 P2.pdf`<br>`topK` — 1–8, default 5 |
| **Out (to the UI)** | Each passage with its `score`, `source`, `chunkIndex` and full `text`, plus `topScore`, `belowFloor` and `duplicatesCollapsed` |
| **Out (to the model)** | The passages and their filenames, with the citation rules — but **not** the scores |

The scores are withheld from the model deliberately. They only mean anything
against measured bands for this corpus, and a model handed `0.73` will treat it
as a confidence. The floor comparison is made in the tool and only its
conclusion is passed on. The UI shows the numbers, where a human can weigh them.

**The measured bands**, from this corpus rather than borrowed:

| Question | Score |
|---|---|
| Off-topic (`what is the capital of France`) | 0.46 – 0.49 |
| Solution-seeking (`show me the working`) | 0.72 – 0.75 |
| Marking or spec prose (`how are marks awarded`) | 0.79 – 0.82 |

`RELEVANCE_FLOOR` is 0.62, which sits in an empty gap between the first band and
the others. Below it the model is told the documents do not cover the question.
Clearing it does **not** mean the answer is present: a question about the formula
booklet scored 0.7292 against a passage that did not contain the formulas.

**Near-duplicates are collapsed.** Every mark scheme opens with the same General
Marking Guidance page, so a marking question used to return five copies of it
from five different papers — one passage filling every slot. Comparison is by
word-shingle *containment*, not Jaccard: the copies are offset because chunk
boundaries fall differently in each paper, so two chunks that are 66% identical
score 0.48 by Jaccard and 0.66 by containment. A real marking query now collapses
around nine duplicates and fills those slots with distinct passages.

**What it is bad at.** Worked solutions. PDF extraction flattens mathematical
layout, so the algebra in a mark scheme arrives as text like
`=+...*h²* ( *c*) 2*h²*`, while the examiner's prose about marking survives
intact. Retrieval therefore surfaces *how marks are awarded* reliably and *how
the question is solved* poorly. The agent is instructed to quote passages
verbatim and never tidy them, because smoothing that into clean mathematics
would invent content no document contains — the same failure as inventing a
number.

The agent is also instructed that a number inside a passage belongs to that
paper's question, is never restated as a result, and is never fed to
`calculate`. The iron rule is unchanged: stated numbers still come from
`calculate`, `symbolic` or `number_theory`.

## What it does not do

There is no tool for any of the following, and the agent is instructed to name the gap rather than produce a plausible-looking answer:

- Series and Taylor expansions — cut because the library returns them unparsed
- Matrix decompositions (SVD, LU) and linear algebra as a dedicated capability
- Statistical distributions, hypothesis tests, probability tables
- Differential equations
- Multivariable and contour integration
- Formal proofs

Limits at finite points work. **Limits at infinity are unreliable** and frequently come back unevaluated; the tool flags this rather than guessing.

One honest caveat on the list above: composition sometimes reaches further than the tool list suggests. Asked for the eigenvalues of a 2×2 matrix, the agent solved the characteristic polynomial with `symbolic` and produced the right answer — obeying the rule that every number comes from a tool. So "no dedicated tool" does not always mean "the agent will refuse".

## Behaviour worth knowing

**Word problems.** Given prose rather than an expression, the agent names the unknown and its units, states the relationship, writes the equation — and then stops and asks whether you want it solved, or want to try it yourself. It solves once you say so. If you have already shown your own attempt, it checks that directly instead.

**Assessed work.** Told the work is being marked, it works a *different* example in full and hands your question back, rather than producing the submittable answer.

## Running it locally

### What you need first

- **Node.js 24+** (the `engines` field pins the major version).
- **A Gemini API key**, free, from [aistudio.google.com/apikey](https://aistudio.google.com/apikey). The chat does not run without one.
- **Optionally, a Cloudflare account** — only for `search_documents`. The free tier covers everything here. Skip it entirely and the other four tools work normally; `search_documents` then fails with a message naming the variables it wanted. Setting it up is its own section below.

  Four things about that index have to match, and every one of them fails **silently** rather than erroring:

  - **The embedding model must be `@cf/baai/bge-base-en-v1.5`** — the same one this agent embeds questions with, set in `agent/lib/document-search.ts`. Ingest with a different model and the question lands in a different vector space from the corpus, so every search returns confident nonsense. This is the worst of the four to get wrong, because the results look plausible.
  - **768 dimensions** and **cosine** metric, both fixed when the index is created and unchangeable afterwards.
  - **A metadata index on `source`**, if you want the per-file filter. It only applies to vectors upserted *after* it exists, so create it before ingesting or re-ingest afterwards — otherwise every filtered search returns nothing at all.

Then:

```bash
npm install
```

### Environment variables

The agent calls Google directly, so the chat needs one credential — a [Gemini
API key](https://aistudio.google.com/apikey):

```
GOOGLE_GENERATIVE_AI_API_KEY=...
```

Copy the committed template and fill it in:

```bash
cp .env.example .env.local
```

`.env.example` lists every variable with a note on what it is for and where to
get it, and holds no values. `.gitignore` excludes `.env*`, with a single
negation so the example itself is tracked — `.env.local` stays ignored, and must.

`GOOGLE_GENERATIVE_AI_API_KEY` is the variable name `@ai-sdk/google` reads by
default, so nothing else needs configuring.

Document search needs three more, from the Cloudflare account holding the
Vectorize index:

```
CF_ACCOUNT_ID=...
CF_API_TOKEN=...
CF_VECTORIZE_INDEX=...
```

The token needs **Workers AI: Read** (to embed the question) and **Vectorize:
Edit** on that account. Without these three the four maths tools still work and
only `search_documents` fails, with a message naming the missing variables —
credentials are read per call rather than at import, so a missing key cannot
take down the agent.

`.env.local` is gitignored, must stay that way, and never leaves the machine — a
deployment needs its own copy of these variables.

### Using the Vercel AI Gateway instead

The gateway route still works, and is what the eval results below were measured
on. Set **`AI_GATEWAY_API_KEY`** in `.env.local`, or run `npx eve link` to pull a
Vercel project's credential into it, and set a gateway model id in
`agent/agent.ts` (`model: "zai/glm-5.2"` — a plain string, no import).

Two things to know if you go that way. The Vercel account behind the credential
needs AI Gateway billing enabled; with no payment method on file every model call
fails with `customer_verification_required` while the app itself looks fine.
And `VERCEL_OIDC_TOKEN` is short-lived — once it expires the failure changes to
`authentication_error`, and `npx eve link` refreshes it.

### Run

```bash
npm run dev
```

Serves the Next.js chat and the eve agent together on http://localhost:3000. This is the one to use day to day. It reads `.env.local` at startup, so a key added while it is running needs a restart.

### Every npm script, and when you would run it

| Script | What it does | When |
|---|---|---|
| `npm run dev` | Next.js chat plus the eve agent on :3000 | Normal development |
| `npm run dev:eve` | The same agent as a terminal REPL, no browser | Checking agent behaviour when the UI is irrelevant |
| `npm test` | 141 unit tests over the pure modules. No model, no network, about two seconds | Before committing; after touching anything under `agent/lib/` or `lib/` |
| `npm run test:watch` | The same tests, re-run on save | While editing one of those modules |
| `npm run typecheck` | `tsc --noEmit` across the project | Before committing. Nothing else type-checks: `next dev` and `tsx` strip types without checking them, so a type error otherwise surfaces at runtime |
| `npm run lint` | Biome's recommended lint rules. Reports only, changes nothing | Before committing. Currently clean, so anything it prints is new |
| `npm run lint:fix` | The same, applying the fixes it can make safely | After `lint` flags something mechanical |
| `npm run eval` | The 14 behavioural evals against the whole agent | After changing `agent/instructions.md`, a tool, or the model. **Costs model requests** — see the quota note above, and pass `-- --max-concurrency 1` |
| `npm run build` | Production Next.js build | To confirm it compiles before deploying |
| `npm start` | Serves the build from `npm run build` | Checking the production build locally; not needed for development |
| `npm run build:eve` | Compiles just the agent — tools, instructions, channels — without Next.js | Fastest check that a new tool compiles: seconds, rather than a full Next build |
| `npm run start:eve` | Starts the agent built by `build:eve` | Running the agent without the web UI |
| `npm run create-index` | Creates the Vectorize index and the metadata index the per-file filter needs | Once, when setting up document search. Safe to re-run |
| `npm run ingest` | Chunks, embeds and upserts everything in `corpus/` | After adding documents. Resumable, and only ever adds — see "Changing the corpus later" |
| `npm run query "…"` | Searches the corpus and prints the passages with scores | Checking retrieval. **Costs no model requests**, so use this rather than the chat while testing the corpus |
| `npm run deploy` | `eve deploy` — deploys to Vercel production, linking the project first if needed | Shipping. Read the environment-variable trap below first, and note that this rewrites `.env.local` |

Formatting is not enforced: Biome's formatter is switched off in `biome.json`, so `lint` never rewrites your layout. Two pairs that are easy to confuse: `dev` and `dev:eve` both run the agent, but only `dev` serves the web chat; `build` is Next.js, while `build:eve` is the agent alone.

## Setting up document search

Optional. Without it the four maths tools work and `search_documents` reports the
variables it is missing.

**No documents are committed here, and there is no shared index.** The corpus this
was built against is Pearson Edexcel exam material, which is copyrighted — you
download your own copies and index them yourself. `corpus/` is gitignored except
for its README, so dropping PDFs in cannot commit them by accident.

### 1. A Cloudflare API token

From [dash.cloudflare.com/profile/api-tokens](https://dash.cloudflare.com/profile/api-tokens),
Create Token → Custom token, with two **account**-scoped permissions:

- **Workers AI: Read** — embeds the text
- **Vectorize: Edit** — creates the index and writes to it

Under Account Resources, include your own account. No zone resources. Copy the
token when it appears; the dashboard will not show it again. Your account ID is on
the right of the dashboard home page.

Both go in `.env.local`, along with a name of your choosing for the index:

```
CF_ACCOUNT_ID=...
CF_API_TOKEN=...
CF_VECTORIZE_INDEX=maths-docs
```

A permission that is missing comes back as a generic `Authentication error`, so a
token that verifies as valid can still be scoped wrongly. If `create-index` fails
on auth, check the two permissions before regenerating anything.

### 2. Create the index

```bash
npm run create-index
```

Creates the Vectorize index with the 768 dimensions and cosine metric the
embedding model requires, then adds a metadata index on `source` so the tool can
filter to one document. Safe to re-run: it reports what already exists rather than
failing.

Order matters here. A metadata index only applies to vectors upserted **after** it
exists, so running this before the first ingest is the difference between a
working per-file filter and one that silently returns nothing.

### 3. Get the documents

`corpus/README.md` has the detail. In short: the **Edexcel A-level Mathematics
(9MA0) specification**, plus the **examiner mark schemes** for ten or so past
papers, both free from Pearson's qualification page. Drop them in `corpus/`.

That README also explains what retrieves badly and why — a formula booklet is
close to useless once extracted, and mark schemes surface examiner commentary
rather than working — which is worth reading before choosing documents.

### 4. Ingest

```bash
npm run ingest
```

Chunks each document at 500 words with 50 of overlap, embeds in batches of 20,
upserts, then waits for the index to catch up — which takes 20–90 seconds and is
not optional. Vectorize becomes queryable a few vectors at a time, so a search run
too early answers confidently from a half-populated index.

Resumable: each chunk is written to `ingest-log.jsonl` as it lands, and a re-run
skips anything already there. If it dies partway through, run it again.

Then check it works, which costs no model requests:

```bash
npm run query "how are method marks awarded"
```

### Changing the corpus later

Ingest only ever **adds**. Deleting a document leaves its vectors in the index;
replacing one while keeping its filename changes nothing, because the log has
already recorded those chunk ids as done. To rebuild, delete the vectors from the
index and delete `ingest-log.jsonl`, then ingest again.

## Deploying, and the environment-variable trap

```bash
npm run deploy
```

**Vercel captures environment variables when a deployment is created, not when a
request arrives.** Adding or changing one does nothing to a deployment that
already exists. So the sequence that looks obviously correct — deploy, then add
the variables in the dashboard, then query — leaves the live agent reporting the
variables as missing while the dashboard plainly shows them present. Add them
first, or redeploy afterwards.

The variables must be scoped to **Production**, since that is the environment a
production deployment reads. To check what is set and where, without revealing
any values:

```bash
npx vercel env ls
```

**`eve deploy` overwrites `.env.local`.** It pulls the Vercel project's
`development` environment into the file on every run, which re-adds a fresh
`VERCEL_OIDC_TOKEN` — deleting that line does not stick. Keys defined only
locally are reported as kept, and have been in practice, but that is the CLI
being careful with a file it rewrites rather than a guarantee. If the Cloudflare
keys ever vanish after a deploy, this is why, and the symptom is the tutor
working while `search_documents` alone fails.

The deployed agent's auth walk ends in `none()`, so it accepts anonymous
requests. With a 20-requests-per-day model quota that is not only an access
question: anyone with the URL can exhaust the day's allowance, after which your
own testing fails with an error that looks like a bug. Turn on Vercel Deployment
Protection unless the deployment is meant to be public.

The model is set in `agent/agent.ts` and is currently `gemini-3.1-flash-lite`,
passed as a provider-authored `LanguageModel` rather than a gateway id:

```ts
model: google("gemini-3.1-flash-lite"),
```

**The free tier is 20 requests per day, per model.** That is the binding
constraint on this project, because the iron rule makes every turn cost several
requests — one model round-trip per tool call. A turn that differentiates and
then evaluates is four or five requests, so 20 a day is roughly four
conversations. The quota is per model, so switching to another free model gives
you a fresh 20; `gemini-3-flash-preview` is the other one that works.

Two traps when choosing a model, both of which report as something other than
what they are:

- **`/v1beta/models` lists models the key cannot actually use.** Every
  `gemini-2.5-*` id appears in that listing and then returns `404 "no longer
  available to new users"` when called. Verify a replacement by calling it, not
  by finding it in the catalog.
- **The pro models return `429` with `limit: 0`**, which reads like a rate limit
  but means the free tier does not include them at all. Only the flash models
  are usable without billing.

## Tests

Two seams, deliberately.

**The pure modules** — deterministic, no model, no network. 141 tests covering numeric evaluation and its refusals, each evaluator escape hatch asserted to fail closed, every symbolic operation, sampler behaviour for polynomials/asymptotes/partially-undefined functions, the number-theory edge cases, the retrieval helpers (shingling, containment, near-duplicate collapsing and the relevance floor), the chat index and the error phrasing.

The retrieval tests cover the pure half of `search_documents` only — the ranking and deduplication logic, with no network. Nothing tests the Cloudflare calls themselves.

```bash
npm test
```

**The agent's behaviour** — 14 eve evals over the whole agent, for the things only observable through the prompt: the iron rule, tool routing, translate-then-ask, and the refusals. These need model credentials.

No eval covers `search_documents`. Nothing currently checks that the agent cites the source filename, quotes rather than paraphrases, or says the documents do not cover a question when the relevance floor is not cleared — which is the behaviour the tool exists to make trustworthy.

```bash
npm run eval -- --max-concurrency 1
```

`--max-concurrency 1` is not optional on a free-tier model. At the default concurrency the runs fail on rate limits, which looks exactly like a behavioural regression.

All 14 evals passed (43 gates) against `zai/glm-5.2` through the AI Gateway. Behavioural results do not transfer between models, so treat that as a result for that model rather than a property of the agent.

**The suite has not been re-validated since the switch to Gemini.** A partial run on `gemini-3-flash-preview` had 7 of 14 passing (29 gates) before the daily quota stopped it, and every one of the 7 failures was a quota error rather than a failed assertion — so it is not evidence either way. The unverified half includes the two behaviours most likely to differ between models, `word-problems/translates-then-asks` and `refusals/assessed-work-method-only`, because both are about what the agent withholds.

At 20 requests per day a full suite run does not fit in one day. To get a real baseline, run it in batches on a single model across two days; splitting a suite across two different models does not produce a valid result for either.

## Known gaps

- **No timeout on symbolic work.** nerdamer is synchronous and never evaluates input as JavaScript, so there is no code-execution path — but a pathological integrand can spin. The cheap unbounded-cost constructs are rejected; a real fix needs a worker.
- **No authentication.** The eve auth walk ends in `none()`, so the deployed agent accepts anonymous requests. Fine for a demo, not for real users — replace it with a real provider before that. Two consequences worth naming: if your corpus is third-party material — the one this was built against is copyrighted exam papers — an open deployment serves passages from it to anyone with the URL; and on a metered model quota, a stranger can exhaust the day's allowance, after which your own requests fail with an error that looks like a bug.
- **No eval for `search_documents`.** The retrieval logic is unit-tested, but nothing checks the behaviour the tool exists for: citing the filename, quoting rather than paraphrasing, and declining when the relevance floor is not cleared.
- **Near-duplicate collapsing is only partly effective.** The containment threshold of 0.5 catches offset copies of the same page, and a marking query typically collapses around nine of them. But some phrasings still return several passages of the same boilerplate: `npm run query "how are method marks awarded"` returns four copies of the "Use of a formula" guidance from four different papers, having collapsed eight others — those four sit just below the threshold. Tightening it would catch them and risks collapsing legitimately distinct neighbours, so it is left where measurement put it.
- **nerdamer-prime is a community fork** whose published TypeScript types disagree with its runtime behaviour in places. Verify by execution, not by types.
