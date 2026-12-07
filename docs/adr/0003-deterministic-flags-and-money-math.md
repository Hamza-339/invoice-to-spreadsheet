# Flags and reconciliation are decided by code, never the model

Claude Haiku's structured output reports raw Fields plus, at most, `null` (unreadable) or an `uncertain: true` flag with a short reason — never a numeric confidence score. Whether a Field gets Flagged is decided entirely by fixed code rules: a required Field is null, the model marked it uncertain, a value fails to parse, a Reconciliation Check fails, or the total comes out negative. All money math (the Reconciliation Check, totals, Export) is done in integer minor units, never floating point.

A Reconciliation Check tolerates up to 1 cent of difference before flagging a mismatch, to absorb benign per-line rounding noise rather than flagging every sub-cent discrepancy.

We rejected letting the model self-report numeric confidence because it's poorly calibrated — a model can be confidently wrong. Pushing the actual flag/no-flag decision into deterministic code makes the system's behavior auditable and reproducible: the same extracted Fields always produce the same Flags, and the rules can be read, tested, and explained to a non-technical client, unlike a model-generated confidence number.
