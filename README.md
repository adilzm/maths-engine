# Maths Engine

A maths tutor that explains method in prose but never performs arithmetic itself. Every number it states comes from a tool call including trivial ones, so it calls a calculator to find out what `2 + 2` is. Because the numbers are borrowed from tools rather than recalled, the tools' limits are the agent's limits, and the agent is instructed to name a gap rather than improvise a value.

Built with [eve](https://eve.dev), the AI SDK, Next.js and AI Elements.

## Screenshots

The premise, in one exchange. Asked what `2 + 2` is, the agent calls `calculate` rather than answering from memory: the tool row is part of the transcript, so a student can see where the number came from:

![Asked "What is 2 + 2?", the agent calls the calculate tool and then answers 4](docs/screenshots/two-plus-two.png)

Explaining the method, with the mathematics typeset rather than left as raw LaTeX:

![The agent explaining the product rule, with typeset mathematics](docs/screenshots/product-rule.png)

The graph the `plot_function` tool produces. The root is marked on the curve, and the caption below the axes lists the features the sampler actually reported, which are the only features the agent is given to describe:

![A plotted derivative with its root marked and reported features listed](docs/screenshots/derivative-plot.png)

The root shown, `0.606517`, is where `x(2 ln x + 1) = 0`, i.e. `e^-0.5`. It is interpolated between samples, so it is approximate by design; an exact value would come from `symbolic`.

## The six tools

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
| **In** | `operation` - one of `simplify`, `expand`, `factor`, `solve`, `differentiate`, `integrate`, `limit`, `taylor`<br>`expression` - 1–300 chars (for `solve`, an equation like `x^2 - 4 = 0`)<br>`variable` - defaults to `x`; naming a variable gives a partial derivative<br>`point` - required for `limit` and `taylor`<br>`order` - for `taylor`, the highest power kept, 0–10, default 4 |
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

### `definite_integral`

A definite integral between finite bounds, evaluated numerically by Simpson's rule over a fixed 2000 intervals. This is what makes integrals like a Gaussian usable, since they have no elementary antiderivative for `symbolic` to find.

| | |
|---|---|
| **In** | `expression` — the integrand, a function of `x`<br>`lower`, `upper` — finite bounds |
| **Out** | `expression`, `lower`, `upper`, `value`, `note` |

The result is an approximation and the `note` says so. An integrand with a singularity anywhere in the range is **refused** rather than estimated — Simpson's rule would otherwise return `Infinity` or a plausible-looking wrong number.

### `matrix`

Linear algebra on numeric matrices up to 10×10, via math.js.

| | |
|---|---|
| **In** | `operation` — one of `determinant`, `inverse`, `eigenvalues`, `multiply`, `transpose`, `solve`<br>`a` — the matrix as an array of rows<br>`b` — second matrix, for `multiply`<br>`vector` — right-hand side, for `solve` |
| **Out** | Varies: `value` for a determinant, `matrix`, `vector`, or `values` for eigenvalues, plus a `note` where the result is numerical |

Eigenvalues come from a numerical routine, so they are approximations; the tool says so, and exact values come from solving the characteristic polynomial with `symbolic`. A singular matrix is refused for both `inverse` and `solve` — math.js's `lusolve` will otherwise happily return a value for a singular system, which would be a confident wrong answer, so the determinant is checked first.

## What it does not do

There is no tool for any of the following, and the agent is instructed to name the gap rather than produce a plausible-looking answer:

- Differential equations, ordinary or partial
- Statistical distributions, hypothesis tests, probability tables
- Matrix factorisations — SVD, LU, QR — and matrix rank
- Infinite series and convergence tests. Finite Taylor expansions *are* supported; deciding whether a series converges is not
- Multivariable and contour integration. Partial derivatives are supported, so gradients are reachable; multiple integrals are not
- Formal proofs

Limits at finite points work. **Limits at infinity are unreliable** and frequently come back unevaluated; the tool flags this rather than guessing.

One honest caveat on the list above: composition sometimes reaches further than the tool list suggests. Before there was a `matrix` tool, the agent answered a request for eigenvalues by solving the characteristic polynomial with `symbolic` — obeying the rule that every number comes from a tool. So "no dedicated tool" does not always mean "the agent will refuse", and the instructions now tell it to look for a route through the tools it has before naming a gap.

## Behaviour worth knowing

**Word problems.** Given prose rather than an expression, the agent names the unknown and its units, states the relationship, writes the equation — and then stops and asks whether you want it solved, or want to try it yourself. It solves once you say so. If you have already shown your own attempt, it checks that directly instead.

**Assessed work.** Told the work is being marked, it works a *different* example in full and hands your question back, rather than producing the submittable answer.

## Running it locally

Requires **Node.js 24+**.

```bash
npm install
```

### The one environment variable

The agent needs a [Vercel AI Gateway](https://vercel.com/docs/ai-gateway) credential. Either works:

- Set **`AI_GATEWAY_API_KEY`** in `.env.local`, using a key created in the Vercel dashboard.
- Or link the directory to a Vercel project, which pulls that project's environment and lands an AI Gateway credential — `VERCEL_OIDC_TOKEN` or `AI_GATEWAY_API_KEY`, whichever the project has — in `.env.local` for you:

```bash
npx eve link
```

**Whichever you choose, the Vercel account behind the credential needs AI Gateway billing enabled.** With no payment method on file, every model call fails with `customer_verification_required` and the chat accepts a message before erroring — the app itself looks fine, so this is easy to misread as a bug in the project.

`VERCEL_OIDC_TOKEN` is also short-lived. Once it expires the failure changes to `authentication_error`; re-run `npx eve link` to refresh it.

`.env.local` is gitignored and must stay that way.

The model is set in `agent/agent.ts` and is currently `zai/glm-5.2`. Confirm any replacement against the live gateway catalog — an ID that is not in it will fail at startup.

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

**The agent's behaviour** — 14 eve evals over the whole agent, for the things only observable through the prompt: the iron rule, tool routing, translate-then-ask, and the refusals. These need gateway credentials.

```bash
npm run eval -- --max-concurrency 1
```

`--max-concurrency 1` is not optional on a free-tier gateway model. At the default concurrency the runs fail with `GatewayRateLimitError`, which looks exactly like a behavioural regression.

All 14 evals passed (43 gates) against `zai/glm-5.2`. Behavioural results do not transfer between models, so treat that as a result for that model rather than a property of the agent.

## Known gaps

- **No timeout on symbolic work.** nerdamer is synchronous and never evaluates input as JavaScript, so there is no code-execution path — but a pathological integrand can spin. The cheap unbounded-cost constructs are rejected; a real fix needs a worker.
- **No authentication.** The eve auth walk ends in `none()`, so the deployed agent accepts anonymous requests. Fine for a demo, not for real users — replace it with a real provider before that.
- **nerdamer-prime is a community fork** whose published TypeScript types disagree with its runtime behaviour in places. Verify by execution, not by types.
