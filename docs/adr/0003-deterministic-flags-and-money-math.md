# Flags and reconciliation are decided by code, never the model

Claude Haiku's structured output reports raw Fields plus, at most, `null` (unreadable) or an `uncertain: true` flag with a short reason — never a numeric confidence score. Whether a Field gets Flagged is decided entirely by fixed code rules: a required Field is null, the model marked it uncertain, a value fails to parse, a Reconciliation Check fails, or the total comes out negative. All money math (the Reconciliation Check, totals, Export) is done in integer minor units, never floating point.

A Reconciliation Check tolerates up to 1 cent of difference before flagging a mismatch, to absorb benign per-line rounding noise rather than flagging every sub-cent discrepancy.

The line-items-sum-to-subtotal check and the subtotal-to-total check are two independent checks, not a chain: the total is always reconciled against the *printed* subtotal, never against the line items sum. When line items don't add up to the printed subtotal, only the subtotal is Flagged — using the (already wrong) line items sum for the total check as well would flag the total too, even though the total is internally consistent with what the Document actually printed.

Discount, shipping, and tax are optional: a missing one defaults to zero and is never Flagged on that basis alone, as long the total still reconciles. A model-reported discount is normalized to a positive deduction before use (`total = subtotal - |discount| + shipping + tax`) — some invoices print the discount itself as a negative number, and subtracting an already-negative value would add it back instead of deducting it.

Money values are parsed by stripping currency symbols (`£`, `€`, `$`, `Rs`) and thousands separators before conversion to integer minor units, so "Rs 1,234.56" and "1234.56" parse identically.

We rejected letting the model self-report numeric confidence because it's poorly calibrated — a model can be confidently wrong. Pushing the actual flag/no-flag decision into deterministic code makes the system's behavior auditable and reproducible: the same extracted Fields always produce the same Flags, and the rules can be read, tested, and explained to a non-technical client, unlike a model-generated confidence number.
