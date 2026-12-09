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

## Docs must track the code they describe

When a diff contradicts a claim in an ADR or this file, update that doc in the same PR. A stale ADR is a worse reference than no ADR.
