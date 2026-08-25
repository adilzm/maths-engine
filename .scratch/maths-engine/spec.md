# Spec: Maths Engine — a tutor that borrows every number

Status: ready-for-agent

## Problem Statement

Students using a general-purpose AI for maths cannot tell the difference between a number the model computed and a number it guessed. Both arrive in the same confident prose. When the model does arithmetic "in its head" it is pattern-matching plausible digits, and a wrong intermediate value quietly poisons every step after it. The student has no way to audit which parts of the working are trustworthy, so they must either check everything by hand — defeating the point — or trust everything, including the parts that are wrong.

Worse, when a student most needs help, the model is most likely to bluff. Ask for a Taylor expansion or an eigendecomposition and a general-purpose assistant will produce something shaped exactly like an answer, with no signal that it has left the region where it is reliable.

## Solution

The Maths Engine is a maths tutor that explains method in words and never performs arithmetic itself. Every number it states is produced by a tool call the student can see, including trivially small ones — it calls a calculator to find out what 2 + 2 is. The prose is the product; the numbers are borrowed and attributed.

Because the numbers come from tools, the tools' limits are the agent's limits, and those limits are visible rather than papered over. When a student asks for something no tool covers, the agent names the gap specifically and offers what it can actually do. A visible gap is a working tutor; a fabricated number is a broken one.

Four tools back it: numeric evaluation, symbolic algebra and calculus, function plotting rendered as a graph, and integer/number-theory facts. For word problems — where the hard skill is translating prose into maths — the agent does the translation out loud, then stops and asks whether the student wants it solved or wants to try it themselves.

## User Stories

1. As a student, I want every number in the working to come from a visible tool call, so that I can tell computed values from guessed ones.
2. As a student, I want the agent to call a calculator even for `2 + 2`, so that there is no privileged class of arithmetic it is allowed to improvise.
3. As a student, I want the method explained in prose before the numbers appear, so that I learn the technique rather than just collecting an answer.
4. As a student, I want to evaluate an arithmetic expression and get the exact value, so that I can check my own working.
5. As a student, I want trigonometric, logarithmic, root and factorial evaluation, so that the tool covers my syllabus and not just four-function arithmetic.
6. As a student, I want to use constants like pi and e by name, so that I do not have to paste a decimal approximation and lose precision.
7. As a student, I want to differentiate an expression symbolically, so that I get the derivative as an expression rather than a number at a point.
8. As a student, I want to integrate an expression symbolically, so that I can check an antiderivative I worked out by hand.
9. As a student, I want to factor, expand and simplify expressions, so that I can verify each algebraic manipulation step separately.
10. As a student, I want to solve an equation for a named variable, so that I get every root rather than the one that was easiest to spot.
11. As a student, I want to evaluate a limit at a finite point, so that I can check a continuity or L'Hopital argument.
12. As a student, I want to be told when a limit came back unevaluated, so that I do not mistake an unresolved expression for the answer.
13. As a student, I want a symbolic result I can then feed to the calculator, so that getting a numeric value from a derivative is two auditable steps rather than one opaque one.
14. As a student, I want to see a function drawn as a graph, so that I can build intuition alongside the algebra.
15. As a student, I want the graph to break at asymptotes rather than drawing a vertical line through them, so that `tan(x)` and `1/x` look like the functions I recognise.
16. As a student, I want the y-axis scaled to the interesting part of the curve, so that one asymptote spike does not flatten everything else into a flat line.
17. As a student, I want roots marked on the graph, so that I can see where the function crosses zero.
18. As a student, I want discontinuities marked on the graph, so that I can see where the function is undefined.
19. As a student, I want the agent to describe only the features the sampler actually reported, so that it does not invent turning points it cannot see.
20. As a student, I want to be told that plotted roots are approximate, so that I solve symbolically when I need an exact value.
21. As a student, I want to see the expression and range that produced a graph, so that I can tell whether the agent plotted what I asked for.
22. As a student, I want primality testing, so that I do not have to trust the agent's recall of whether a number is prime.
23. As a student, I want prime factorisation with exponents, so that I can use it for HCF, LCM and surd simplification.
24. As a student, I want the full divisor list of an integer, so that I can reason about factor pairs.
25. As a student, I want HCF and LCM of two integers, so that I can check fraction and ratio work.
26. As a student giving a word problem, I want the agent to name the unknown and its units, so that I learn how to set a problem up.
27. As a student giving a word problem, I want the agent to state the relationship the quantities satisfy before writing an equation, so that I see where the equation came from.
28. As a student giving a word problem, I want the agent to stop after setting it up and ask whether I want to solve it, so that I get the chance to try the part I am actually being assessed on.
29. As a student who has already shown my own attempt, I want the agent to check my work directly without withholding the setup, so that it does not make me redo something I have done.
30. As a student, I want the agent to refuse to state a number no tool produced, so that "I can't compute that" is a possible answer rather than a guess.
31. As a student, I want the agent to name specifically which capability it lacks, so that I know whether to look elsewhere or rephrase.
32. As a student, I want the agent to admit it has no series or Taylor expansion tool, so that I am not handed fabricated coefficients.
33. As a student, I want the agent to admit it cannot do matrix decompositions, differential equations, statistical tables or formal proofs, so that its silence about a topic is never mistaken for competence.
34. As a student whose work is being assessed, I want the agent to teach the method on a different example rather than produce my submittable answer, so that I am not handed an academic integrity problem.
35. As a student, I want the assessed-work refusal delivered matter-of-factly, so that asking a maths question does not earn me a lecture.
36. As a student who has not mentioned assessment, I want to not be interrogated about it, so that ordinary questions stay frictionless.
37. As a student, I want non-maths requests declined in one sentence and redirected, so that the tool stays what it says it is.
38. As a student, I want mathematics rendered as typeset LaTeX, so that fractions, powers and integrals are readable.
39. As a student, I want prose kept short and unpadded, so that the method is not buried in filler.
40. As a student, I want my conversation to survive a page refresh, so that I do not lose a long worked problem.
41. As a student, I want a shareable URL for a session, so that I can send my working to a classmate or tutor.
42. As a student, I want a malformed expression to produce an explanation of what was wrong, so that I can fix it rather than guess.
43. As an operator, I want student expressions evaluated without any path to arbitrary code execution, so that a hostile input cannot compromise the server.
44. As an operator, I want the expression language stripped of its own escape hatches, so that a crafted expression cannot re-enter the parser or import code.
45. As an operator, I want input length and complexity bounded, so that one request cannot monopolise the server.
46. As an operator, I want each evaluation to run in a fresh empty scope, so that no state leaks between students.
47. As an operator, I want integer tool inputs bounded, so that a large factorisation request cannot hang a worker.
48. As a developer, I want the maths modules testable without a model call, so that correctness tests run fast and deterministically in CI.
49. As a developer, I want the agent's behavioural rules covered by evals, so that a prompt edit that breaks the iron rule fails the build.
50. As a developer, I want an eval asserting the calculator is called for trivial arithmetic, so that the product's defining constraint is regression-tested.
51. As a developer, I want an eval asserting the agent does not solve in the same turn it translates a word problem, so that the teaching protocol is enforced rather than hoped for.
52. As a developer, I want the plot's point array withheld from the model, so that it cannot read values off the samples and present them as computed results.

## Implementation Decisions

**Framework and stack.** eve (filesystem-first agent framework) with the Next.js Web Chat channel, scaffolded via `eve init --channel-web-nextjs`. `withEve()` wraps the Next config so the agent and the web app run as one project and one deploy; the browser only ever talks to the Next.js origin. AI Elements supplies the chat primitives. The published eve docs are incomplete on the streaming and tool-part contract — the bundled `node_modules/eve/docs` are authoritative and version-matched, and must be read before touching this area.

**Model configuration is unresolved.** The scaffold rejected the intended Anthropic model ID as absent from the AI Gateway catalog, so the agent currently runs the scaffold default. Whoever picks up this spec must confirm a model ID against the live gateway catalog rather than assuming one. Reasoning effort should be set alongside it.

**Four tools, not three.** The original concept named three. Undergraduate scope plus the "never state an unsourced number" rule forces a split between numeric and symbolic work, because they return different kinds of thing: `calculate` returns a number, `symbolic` returns an expression. Collapsing them would either weaken the numeric evaluator's hardening or blur what the model is allowed to quote.

- `calculate` — numeric evaluation of a single expression to one real number.
- `symbolic` — simplify, expand, factor, solve, differentiate, integrate, limit.
- `plot_function` — samples a function of x; the UI draws it.
- `number_theory` — primality, factorisation, divisors, HCF, LCM.

Tool names are derived from filenames under the agent's `tools/` directory, so the filename *is* the model-facing API and renaming a file is a breaking change.

**Two engines, deliberately.** math.js handles numerics; nerdamer-prime handles symbolics. Neither is used for the other's job. math.js's own security guidance recommends disabling its `simplify` and `derivative` for untrusted input, which would be a direct conflict if symbolic work went through the same instance.

**Evaluator hardening.** Following math.js's documented security recommendations: capture `evaluate` before installing overrides, then disable `import`, `createUnit`, `reviver`, `evaluate`, `parse`, `simplify`, `derivative` and `resolve` inside the expression language. The captured reference still evaluates while nothing reachable *from a parsed expression* can import code or re-enter the parser. On top of that: a length cap, rejection of `;` so one call cannot chain statements or assign state, and a fresh empty scope object per evaluation.

Results are narrowed to finite real numbers. Booleans, matrices, complex numbers, units, `NaN` and infinities are all legitimate math.js outputs that this tool deliberately refuses, each with an explanation naming what came back instead. The error text is written for the model to act on, so it can correct its own expression rather than fill the gap with a guess.

**The `symbolic` risk profile is time, not code.** nerdamer parses its own expression language and never evaluates input as JavaScript, so there is no code-execution path. A pathological integrand can nonetheless spin, and the library is synchronous. Currently bounded only by a length cap; a real timeout needs a worker or child process. **This is a known gap and should be closed before the agent faces untrusted users.**

**Unevaluated symbolic results are first-class.** nerdamer returns some limits and integrals with the operator still present — it has given up. The tool detects this and returns an explicit `unevaluated` boolean plus a note instructing the agent to report the failure rather than quote the output. This is the mechanism that keeps the honesty rule enforceable at the tool boundary instead of relying on the prompt.

**Series and Taylor expansion are cut from scope.** nerdamer-prime has no working series function; it returns the call unparsed. Rather than ship an operation that silently fails, the operation was removed and the absence written into the instructions as a named gap. Limits at infinity are supported but unreliable and routinely come back unevaluated.

**nerdamer's TypeScript types are incomplete.** It ships types, but they do not cover the surface actually used, and some operations exist only as top-level functions rather than expression methods. A narrow hand-written facade declares just the used surface. Do not widen it speculatively; each addition should be verified by execution, because the published types disagree with runtime.

**Plot output is self-describing.** `plot_function` returns the sampled points plus the metadata that makes them interpretable: observed y-range, interpolated roots, detected discontinuities, and defined/undefined sample counts. Undefined samples are `null` rather than omitted, which is what lets the renderer break the line. Discontinuity detection distinguishes an asymptote from a root by magnitude of jump against a median-based threshold — a sign change across a huge jump is an asymptote, not a crossing. Median rather than mean, because the spikes being detected would otherwise skew the threshold that detects them.

**`toModelOutput` is the load-bearing decision.** The model receives only a prose summary of the plot's reported features; the point array goes to the UI alone. This is not a context-size optimisation. Handing the model hundreds of coordinates would let it read a value off a sample and state it as a result — arithmetic it never asked a tool for. Withholding the array makes the instruction "describe only reported features" structurally true rather than merely requested. Any future tool returning bulk numeric data must apply the same projection.

**Number theory is written out, not delegated.** Trial division, prime factorisation, divisor enumeration and Euclid's algorithm are implemented directly so their bounds and behaviour are explicit and inspectable, with an integer ceiling keeping trial division bounded. Nothing here needs a dependency, and a student asking "why is this prime" deserves an answer that is readable in the codebase.

**Chart rendering.** Recharts, because AI Elements ships no chart primitive. The renderer intercepts completed `plot_function` tool parts in the message component and draws a graph, leaving the tool call itself collapsed beneath it so the expression and range stay auditable. `connectNulls={false}` is load-bearing: it is what breaks the line at asymptotes. The y-domain trims the outer 2% of sampled values before padding, so an asymptote cannot flatten the visible curve. Tool outputs arrive as `unknown` on the stream, so the payload is narrowed by an explicit guard and the chart renders nothing rather than crashing on an unexpected shape.

**Instructions carve out what the iron rule does not cover.** Two categories of number are not tool-sourced and must not be: numbers the student supplied, and numbers that are part of the problem's structure (an exponent about to be differentiated, a matrix order). Without this carve-out the rule makes restating the question impossible.

**Word-problem protocol.** Translate out loud — name the unknown and units, state the relationship, write the equation — then stop and ask. Solving must not happen in the same message as the translation. The exception is a student who has already shown their own attempt; they have done the setup, so there is nothing to withhold. This costs a round trip on every word problem and that is the intended trade.

## Testing Decisions

**What makes a good test here.** Assert on what a caller can observe: the value returned, the error raised, the tool that was called, the text the student sees. Never assert on how a result was reached. Specifically: do not assert on the internal shape of the median-threshold heuristic, the exact sample count behind an interpolated root, or the phrasing of an internal note — assert that `tan(x)` reports discontinuities near its asymptotes and no spurious root at them. A test that breaks when the detection heuristic is improved but its output stays correct is a bad test.

**Two seams, and only two.**

*Seam 1 — the pure maths modules.* The evaluator wrapper, the symbolic engine and the function sampler are plain functions over plain data: no model, no network, no framework. Everything about maths correctness and evaluator hardening is tested here, deterministically and in milliseconds. This covers: numeric evaluation and its refusals (matrices, booleans, infinities, NaN); each hardening case as an explicit assertion that the attack fails closed — `import`, `parse`, constructor access, statement chaining, over-length input; every symbolic operation against a known-correct result; the `unevaluated` flag firing on a limit at infinity; sampler behaviour for a polynomial (roots, no discontinuities), an asymptotic function (discontinuities, no spurious roots there), a partially-undefined function (`log` over a range spanning zero), and an invalid range; and every number-theory operation including the edge cases that must error rather than return (factorising 1, divisors of 0, HCF with a missing second operand) and at least one Carmichael number to pin that primality is real rather than a Fermat approximation.

*Seam 2 — eve evals over the whole agent.* The product's defining behaviours are prompt behaviours and are invisible at seam 1. Evals exercise the same HTTP surface students hit, so a pass means the agent booted, accepted a request and behaved. This covers: `calculate` being called for trivial arithmetic (`t.calledTool`); tool selection routing symbolic work away from the calculator and vice versa; a word problem producing a setup with no solve tool call in that turn (`t.notCalledTool` plus a judge assertion that it asked); a named out-of-scope request producing an explicit statement of the gap and no fabricated number; an assessed-work request producing method-only help; a non-maths request being declined; and `t.noFailedActions()` on the happy paths.

**The tool `execute` wrappers get no seam of their own.** They are thin — schema validation, a call into a lib module, error re-wrapping — and are covered from both sides already. Adding a third seam there would re-test what seams 1 and 2 cover and couple tests to the tool boundary's internals.

**Tooling.** No unit-test runner is currently installed. Add one for seam 1 (vitest, or `node:test` with native type stripping if avoiding the dependency matters more than ergonomics). Seam 2 needs an `evals/` directory with exactly one `evals.config.ts` at its root, run via the existing `eval` script. The eval directory does not exist yet.

**Running the evals.** The suite must run with `--max-concurrency 1` on a free-tier gateway model. At the default concurrency of 8 the runs fail with `GatewayRateLimitError` and look like behavioural regressions; the same evals pass serially. Paid credits remove the need.

**Two assertions were wrong on first contact, and the agent was right.** The assessed-work eval matched on the word "method" while the agent said "apply the same three steps to your equation"; the eigenvalue eval asserted a refusal for something the agent correctly derived. Both were loosened. Expect behavioural assertions to need one round of contact with reality before they mean anything — and check whether the agent is right before changing the agent.

**Prior art.** There is none in this repo — it is a fresh scaffold, and this spec establishes the pattern. Follow the bundled eve eval documentation for structure: one eval per `.eval.ts` file, file path as identity, `defineEval` with an async `test(t)`. Prefer deterministic scoped assertions (`calledTool`, `notCalledTool`, `messageIncludes`, `toolOrder`) and reach for `t.judge.autoevals.closedQA` only for genuinely free-form criteria such as "asked whether the student wanted it solved". Note that `calledTool` and `usedNoTools` are mutually exclusive in one run. The ask-before-solving turn is *not* a human-in-the-loop park, so `t.parked()` is the wrong assertion for it — the agent simply stops and asks in text.

**Judge assertions are soft by default** and must be given an explicit threshold to gate. The behaviours worth gating are the iron rule and the no-solve-on-translation rule; tone and phrasing should stay soft so cosmetic drift does not fail CI.

**A fixture agent using `mockModel`** gives deterministic coverage of the runtime and tool-loop wiring without provider calls. Because the model is part of the agent definition, this needs a dedicated fixture agent rather than a flag on the real one.

## Out of Scope

- Series, Taylor and Laurent expansions. No working library support; deliberately cut.
- Matrix decompositions — SVD, LU — and linear algebra generally as a dedicated capability. Note the correction found by eval: small eigenvalue problems *are* reachable, because the agent composes `symbolic` to solve the characteristic polynomial. Composition reaches further than the tool list suggests, so "no dedicated tool" must not be read as "the agent will refuse".
- Statistical distributions, hypothesis tests and probability tables.
- Differential equations, ordinary or partial.
- Multivariable and contour integration.
- Formal proof construction or verification.
- Reliable limits at infinity. Supported but unreliable; the honest-failure path is in scope, making them work is not.
- Multi-series plots on one set of axes, and plotting a function beside its derivative. The sampler and payload are single-series by design.
- Complex numbers, units and matrices as `calculate` results. Explicitly refused rather than unimplemented.
- Interactive graphs: pan, zoom, crosshair readout beyond the default tooltip.
- Step-by-step derivations generated by the symbolic engine. It returns a result; the *method* is the agent's prose.
- Socratic questioning that withholds the translation of a word problem. Considered and rejected in favour of translate-then-ask.
- Persistent student profiles, progress tracking, spaced repetition.
- Authentication and per-user authorization. The scaffold's default browser policy has not been reviewed for production.
- Image or handwriting input.
- Resolving the outstanding npm advisories in the scaffold's own dependencies (`next`, `postcss`, `sharp`, `nanoid`). Pre-existing and unrelated to this feature; `audit fix --force` would move Next off its preview pin.

## Further Notes

**The coverage gap is structural, not a defect.** Undergraduate scope plus "refuse what you have no tool for" guarantees the agent will sometimes decline. Scoped tools make it rare; nothing makes it zero. This was raised before building and accepted deliberately. Anyone tempted to soften it by letting the agent estimate "just this once" should understand they are removing the product's only real guarantee.

**Symbolic timeout is the highest-priority follow-up.** It is the one known hole that a hostile or merely unlucky input can exploit, and closing it needs a worker or child process because the library is synchronous.

**nerdamer-prime is the weakest link in the stack** — a community fork of an abandoned project, and the only dependency here whose published types disagree with its runtime behaviour. Verify by execution, not by types. If it becomes unmaintained, the `symbolic` tool is the module that has to be rehomed, which is part of why it is a separate module from `calculate`.

**Root values from plotting are interpolated between samples** and therefore approximate. Increasing the sample count narrows the error but never removes it. Exact roots come from `symbolic`. The tool says so in its own output so the agent cannot forget.

**No ADRs or domain glossary exist in this repository.** The vocabulary used throughout — the iron rule, seams, unevaluated results, the tool-sourced/structural distinction — is established by this spec and the agent instructions. If this project grows, those are the terms worth capturing formally.
