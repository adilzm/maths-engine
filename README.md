# Maths Engine

A maths tutor that explains method in prose but never performs arithmetic itself. Every number it states comes from a tool call including trivial ones, so it calls a calculator to find out what `2 + 2` is. Because the numbers are borrowed from tools rather than recalled, the tools' limits are the agent's limits, and the agent is instructed to name a gap rather than improvise a value.

Built with [eve](https://eve.dev), the AI SDK, Next.js and AI Elements. The model is Gemini, called directly through `@ai-sdk/google`.

## Screenshots

The premise, in one exchange. Asked what `2 + 2` is, the agent calls `calculate` rather than answering from memory: the tool row is part of the transcript, so a student can see where the number came from:

![Asked "What is 2 + 2?", the agent calls the calculate tool and then answers 4](docs/screenshots/two-plus-two.png)

Explaining the method, with the mathematics typeset rather than left as raw LaTeX:

![The agent explaining the product rule, with typeset mathematics](docs/screenshots/product-rule.png)

The graph the `plot_function` tool produces. The root is marked on the curve, and the caption below the axes lists the features the sampler actually reported, which are the only features the agent is given to describe:

![A plotted derivative with its root marked and reported features listed](docs/screenshots/derivative-plot.png)

The root shown, `0.606517`, is where `x(2 ln x + 1) = 0`, i.e. `e^-0.5`. It is interpolated between samples, so it is approximate by design; an exact value would come from `symbolic`.

## The four tools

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

Requires **Node.js 24+**.

```bash
npm install
```

### The one environment variable

The agent calls Google directly, so the only credential it needs is a [Gemini
API key](https://aistudio.google.com/apikey):

```
GOOGLE_GENERATIVE_AI_API_KEY=...
```

in `.env.local`. That variable name is the one `@ai-sdk/google` reads by
default, so nothing else needs configuring.

`.env.local` is gitignored and must stay that way.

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

Serves the Next.js chat and the eve agent together on http://localhost:3000. For the terminal REPL instead of the web UI:

```bash
npm run dev:eve
```

## Tests

Two seams, deliberately.

**The pure maths modules** — deterministic, no model, no network. 90 tests covering numeric evaluation and its refusals, each evaluator escape hatch asserted to fail closed, every symbolic operation, sampler behaviour for polynomials/asymptotes/partially-undefined functions, and the number-theory edge cases.

```bash
npm test
```

**The agent's behaviour** — 14 eve evals over the whole agent, for the things only observable through the prompt: the iron rule, tool routing, translate-then-ask, and the refusals. These need model credentials.

```bash
npm run eval -- --max-concurrency 1
```

`--max-concurrency 1` is not optional on a free-tier model. At the default concurrency the runs fail on rate limits, which looks exactly like a behavioural regression.

All 14 evals passed (43 gates) against `zai/glm-5.2` through the AI Gateway. Behavioural results do not transfer between models, so treat that as a result for that model rather than a property of the agent.

**The suite has not been re-validated since the switch to Gemini.** A partial run on `gemini-3-flash-preview` had 7 of 14 passing (29 gates) before the daily quota stopped it, and every one of the 7 failures was a quota error rather than a failed assertion — so it is not evidence either way. The unverified half includes the two behaviours most likely to differ between models, `word-problems/translates-then-asks` and `refusals/assessed-work-method-only`, because both are about what the agent withholds.

At 20 requests per day a full suite run does not fit in one day. To get a real baseline, run it in batches on a single model across two days; splitting a suite across two different models does not produce a valid result for either.

## Known gaps

- **No timeout on symbolic work.** nerdamer is synchronous and never evaluates input as JavaScript, so there is no code-execution path — but a pathological integrand can spin. The cheap unbounded-cost constructs are rejected; a real fix needs a worker.
- **No authentication.** The eve auth walk ends in `none()`, so the deployed agent accepts anonymous requests. Fine for a demo, not for real users — replace it with a real provider before that.
- **nerdamer-prime is a community fork** whose published TypeScript types disagree with its runtime behaviour in places. Verify by execution, not by types.
