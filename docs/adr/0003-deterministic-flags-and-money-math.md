# Flags and reconciliation are decided by code, never the model

Claude Haiku's structured output reports raw Fields plus, at most, `null` (unreadable) or an `uncertain: true` flag with a short reason — never a numeric confidence score. Whether a Field gets Flagged is decided entirely by fixed code rules: a required Field is null, the model marked it uncertain, a value fails to parse, or a Reconciliation Check fails. All money math (the Reconciliation Check, totals, Export) is done in integer minor units, never floating point.

We rejected letting the model self-report numeric confidence because it's poorly calibrated — a model can be confidently wrong. Pushing the actual flag/no-flag decision into deterministic code makes the system's behavior auditable and reproducible: the same extracted Fields always produce the same Flags, and the rules can be read, tested, and explained to a non-technical client, unlike a model-generated confidence number.
