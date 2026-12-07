# Coding Standards

Read during review, not implementation. Judgement calls that no automated check substitutes for.

## Money math

Money fields are always integer minor units (e.g. cents), never floating point. This applies everywhere money is touched: the Reconciliation Check, totals, Export. See `docs/adr/0003-deterministic-flags-and-money-math.md`.

## Flag messages

A Flag's `message` always comes from the `FLAG_MESSAGES` lookup (keyed by `FlagReason`), never inlined at the call site. This keeps a flag's reason and its displayed message from drifting apart as reasons are added.

## Flags are code-decided

Whether a Field gets Flagged is decided entirely by fixed code rules, never a model-reported confidence score. See `docs/adr/0003-deterministic-flags-and-money-math.md`.
