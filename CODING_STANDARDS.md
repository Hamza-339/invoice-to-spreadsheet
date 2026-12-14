# Coding Standards

Read during review, not implementation. Judgement calls that no automated check substitutes for.

## Money math

Money is always integer minor units, parsed through the one shared `parseMoney`, never floating point or a second local parser. See `docs/adr/0003-deterministic-flags-and-money-math.md`.

## Reconciliation uses the printed subtotal

The total check reconciles against the printed subtotal, never the line items sum. See `docs/adr/0003-deterministic-flags-and-money-math.md`.

## Flag messages

A Flag's `message` always comes from the `FLAG_MESSAGES` lookup, as a plain-English sentence, never inlined or a raw field path. See `docs/adr/0003-deterministic-flags-and-money-math.md`.

## Flags are code-decided

Whether a Field gets Flagged is decided entirely by fixed code rules, never a model-reported confidence score. See `docs/adr/0003-deterministic-flags-and-money-math.md`.

## Normalization must stay in sync with reconcile.ts

Any normalization `reconcile.ts` applies to a raw Field (e.g. discount's sign - the model sometimes reports it as a negative number, normalized to a positive deduction) must not be silently skipped by another consumer re-parsing that same Field. Before adding a second parser over a raw Field, check `reconcile.ts` for an existing normalization and reuse or match it.

## Slow routes need maxDuration

Any API route that calls an external model (Haiku vision, etc.) must set `export const maxDuration` above Vercel Hobby's 10s default. Missing this causes the function to be killed mid-request on a real invoice.

## Docs must track the code they describe

When a diff contradicts a claim in an ADR or this file, update that doc in the same PR. A stale ADR is a worse reference than no ADR.

Watch for a hyphenated compound (e.g. "plain-English") split across a hard-wrapped line in a
`.md` file — the line break renders as a space, turning it into "plain- English" on the page.

## Lessons from live-model testing go in one place

When testing against the real model (not a mocked/fake client) uncovers a gap no mocked test
caught, add an entry to `docs/model-behavior-lessons.md` in the same PR, not just the commit
message — a commit message isn't found again without digging back through git history.

## Validate fetched payloads, not just status

A 2xx response can still carry an empty or wrong body (a stale cache entry, a proxy or browser extension that strips the payload, a truncated transfer). Before forwarding fetched bytes to another endpoint or parser, check the content itself (e.g. a magic-byte header), not just `response.ok`.

## Glossary vocabulary

`npm run lint` fails on a genuinely new use of a term `GLOSSARY.md` lists under `_Avoid_` (`scripts/check-glossary-avoid.mjs`). When it fires: rename to the glossary's preferred term unless the match is a legitimate exception (a real Web API name, or ordinary English unrelated to the domain sense being avoided) - in that case regenerate `scripts/glossary-avoid-baseline.json` via `node scripts/check-glossary-avoid.mjs --write-baseline` and review the diff, since that command also re-baselines every other current match, not just the new one.

## Verify security tooling with a positive control

A dependency's own deprecation notice can be wrong for this repo's purposes: `secretlint`'s `@secretlint/secretlint-rule-preset-recommend` package says "Built into secretlint v14 and later, remove this package" - but removing it makes the preset resolve to zero rules, and `secretlint` exits 0 (silently scanning nothing) rather than erroring. Keep that package an explicit `devDependency` regardless of the notice. More generally: any change to a security-scanning dependency (secretlint, a lint rule, a CI gate) needs a positive-control test in the same PR - confirm the check still fails on a known-bad input - not just a clean pass on the current repo. A guardrail that only ever shows green cannot be told apart from one that stopped running.

## Testing

Component tests assert on raw DOM properties (e.g. `button.disabled`, `input.value`), not `@testing-library/jest-dom` matchers (`toBeDisabled`) — this repo doesn't depend on jest-dom.
