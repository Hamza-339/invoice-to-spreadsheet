# Eval harness

Runs the real extraction pipeline (`extractDocument` + the real Haiku `ModelClient`, the same
code `/api/extract` uses) against the labelled Eval Documents in `documents/`, and reports
field accuracy, mismatch detection, and flag rate. See the **Eval** entry in the root
`GLOSSARY.md` for what this is and how it differs from the demo "Try with sample invoices" set.

## Running it

```
npm run eval
```

Requires `ANTHROPIC_API_KEY` (read from `.env`). Calls the real, paid Haiku API - deliberately
not wired into `ci.yml`. While developing the harness itself, limit the run to avoid spending
on the full set:

```
npm run eval -- --limit=5
```

## Files

- `documents/*.pdf`, `documents/*.png` - the 36 labelled Documents (24 clean, 12 with a
  deliberate defect: wrong total, line items that don't add up, missing tax, or a degraded/
  illegible capture).
- `documents/ground-truth.json` - the true Fields and expected Reconciliation Check flag (if
  any) for each Document.
- `generate-documents.mjs` - regenerates the above. Re-run with
  `node eval/generate-documents.mjs` if the Document set needs to change.
- `score.ts` - the pure scoring core (`scoreDocument`, `aggregateScores`); unit-tested in
  `score.test.ts` with hand-built ground truth and outcomes, independent of the real pipeline.
- `runEval.ts` - the harness entry point `npm run eval` runs.

## Reading the numbers

- **Field accuracy** - the fraction of fields across all Documents that match ground truth,
  overall and per field.
- **Mismatch detection rate** - of the Documents with an injected arithmetic defect (wrong total,
  line items don't add up, missing tax), the fraction where the expected Reconciliation Check
  flag was actually raised. Reads as `1` (vacuously) if no Document in the run has an injected
  defect - e.g. during a `--limit` smoke run over only clean Documents.
- **Flag rate** - the fraction of all Documents that resolved as `Flagged` or `Failed`, not just
  `Ok`. On the full set this should sit close to 12/36 (the defect Documents) unless a clean
  Document is being flagged unexpectedly, which is itself worth investigating. The 3
  `degraded_capture` Documents are expected to score near-0% field accuracy by design (see the
  comment in `generate-documents.mjs`) - that's the correct outcome for an unreadable capture,
  not a scoring bug.
