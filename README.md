# Invoice to Spreadsheet

Drag in a batch of invoices or receipts (PDF, JPG, or PNG) and get back a clean, reviewed
spreadsheet. Claude Haiku vision reads each document, rows stream live into a table,
deterministic code checks the arithmetic (totals, subtotals, tax), anything uncertain is
flagged for a quick human review, and the result exports as CSV or XLSX.

## Live demo

**[invoice-to-spreadsheet.vercel.app](https://invoice-to-spreadsheet.vercel.app)**

No sign-up required. Click **Try with sample invoices** on the page to see it run against a
handful of built-in sample documents without uploading anything of your own.

## How it works

1. Add up to 10 invoices or receipts as a batch.
2. Each document is read by Claude Haiku (vision) and turned into structured fields: vendor,
   date, line items, subtotal, tax, total, and so on.
3. Deterministic code (not the model) checks that the numbers actually add up.
4. Anything that doesn't check out — a missing field, a number that doesn't parse, totals
   that don't reconcile, or a document the model just couldn't read — gets flagged with a
   plain-English reason so it's easy to review and fix.
5. Export the reviewed batch as CSV or XLSX.

## Accuracy

These results are from a manual run of the project's eval harness against the real Claude
Haiku model (not mocked), over a **synthetic set of 36 test documents** built specifically
for this measurement — clean invoices and receipts plus documents with a deliberate problem
(a wrong total, numbers that don't add up, a missing tax line, or a photo too blurry to
read).

- **100% field accuracy** on the 33 documents that were actually readable — every vendor,
  date, line item, and total came back correct.
- **All 9 documents with a deliberate arithmetic problem were caught**, each flagged with
  the correct reason (e.g. "total doesn't match", "missing a required field").
- **All 3 unreadable documents were correctly rejected** as Failed, rather than being guessed
  at or silently producing wrong numbers.

This eval is run by hand, not automatically on every change, because each run calls the real,
paid Claude API. See [`eval/README.md`](eval/README.md) for how to run it and what the
numbers mean.

## Tech stack

- Next.js (TypeScript, App Router), deployed on Vercel.
- Claude Haiku (vision) via the Anthropic SDK for document extraction.
- Deterministic reconciliation logic in plain TypeScript — the model never decides what
  counts as a flag.
- Vitest for tests; GitHub Actions for CI (lint, typecheck, test, build on every PR).

## Local development

```
npm install
npm run dev
```

Requires an `ANTHROPIC_API_KEY` in a local `.env` (your own Anthropic key) to actually
extract documents. Open http://localhost:3000.

## Checks

```
npm run lint
npm run typecheck
npm run test
npm run build
```

These are the same checks CI runs on every pull request (`.github/workflows/ci.yml`).
