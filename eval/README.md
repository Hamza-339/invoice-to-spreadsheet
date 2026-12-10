# Eval harness

Runs the real extraction pipeline (`extractDocument` + the real Haiku `ModelClient`, the same
code `/api/extract` uses) against the labelled fixture set in `fixtures/`, and reports field
accuracy, mismatch detection, and flag rate. See the **Eval** entry in the root `GLOSSARY.md`
for what this is and how it differs from the demo "Try with sample invoices" set.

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

- `fixtures/*.pdf`, `fixtures/*.png` - the 36 labelled Documents (24 clean, 12 with a
  deliberate defect: wrong total, line items that don't add up, missing tax, or a degraded/
  illegible capture).
- `fixtures/ground-truth.json` - the true Fields and expected Reconciliation Check flag (if
  any) for each fixture.
- `generate-fixtures.mjs` - regenerates the above. Re-run with `node eval/generate-fixtures.mjs`
  if the fixture set needs to change.
- `score.ts` - the pure scoring core (`scoreFixture`, `aggregateScores`); unit-tested in
  `score.test.ts` with hand-built ground truth and outcomes, independent of the real pipeline.
- `runEval.ts` - the harness entry point `npm run eval` runs.

## Reading the numbers

- **Field accuracy** - the fraction of fields across all fixtures that match ground truth,
  overall and per field.
- **Mismatch detection rate** - of the fixtures with an injected arithmetic defect (wrong total,
  line items don't add up, missing tax), the fraction where the expected Reconciliation Check
  flag was actually raised. Reads as `1` (vacuously) if no fixture in the run has an injected
  defect - e.g. during a `--limit` smoke run over only clean fixtures.
- **Flag rate** - the fraction of all fixtures that resolved as `Flagged` or `Failed`, not just
  `Ok`. On the full set this should sit close to 12/36 (the defect fixtures) unless a clean
  fixture is being flagged unexpectedly, which is itself worth investigating.
