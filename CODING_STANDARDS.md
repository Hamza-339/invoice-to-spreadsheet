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
