# Coding Standards

Read during review, not implementation. Judgement calls that no automated check substitutes for.

## Money math

Money fields are always integer minor units (e.g. cents), never floating point. This applies everywhere money is touched: the Reconciliation Check, totals, Export. Every money string — line item amount or Document-level total alike — goes through the single shared `parseMoney` (`src/domain/reconciliation/parseMoney.ts`); never write a second, local parsing routine. It strips currency symbols (`£`, `€`, `$`, `Rs`) and detects the decimal separator rather than assuming one fixed format, so "1,300.00" (US/UK) and "1.300,00" (European) both parse correctly. A model-reported discount is normalized to a positive deduction before use, since some invoices print it as a negative number. See `docs/adr/0003-deterministic-flags-and-money-math.md`.

## Reconciliation uses the printed subtotal

The total-reconciliation check always uses the printed (declared) subtotal, never the line items sum, even when the two disagree. A line-items/subtotal mismatch is Flagged once, on the subtotal — it must never cascade into a second Flag on the total. See `docs/adr/0003-deterministic-flags-and-money-math.md`.

## Flag messages

A Flag's `message` always comes from the `FLAG_MESSAGES` lookup (keyed by `FlagReason`), never inlined at the call site. This keeps a flag's reason and its displayed message from drifting apart as reasons are added. Messages are plain English, complete sentences a non-technical client can read without translation (e.g. "Total does not match subtotal plus tax."), never a raw field path or short jargon fragment.

## Flags are code-decided

Whether a Field gets Flagged is decided entirely by fixed code rules, never a model-reported confidence score. See `docs/adr/0003-deterministic-flags-and-money-math.md`.
