# Invoice to Spreadsheet

Drop in a batch of invoices or receipts and get back one clean, checked spreadsheet — no manual
typing, no copy-pasting numbers out of PDFs by hand.

Any business that processes invoices or receipts by re-typing them into a spreadsheet loses
time and makes mistakes doing it. This app reads the documents, checks the arithmetic itself,
and only asks a human to look at the handful of rows that actually need it.

## Live demo

**[invoice-to-spreadsheet.vercel.app](https://invoice-to-spreadsheet.vercel.app)**

No sign-up required. Click **Try with sample invoices** on the page to see it run against a
handful of built-in sample documents without uploading anything of your own.

![The app after processing three sample invoices: a batch summary bar showing 3 documents, 3 Ok, 0 flagged, 0 failed, and a table listing each document's vendor, invoice number, date, currency, and total, with one row expanded to show its line items and totals breakdown.](docs/images/screenshot.png)

## How it works

1. Add up to 10 invoices or receipts (PDF, JPG, or PNG) to a batch.
2. Each document is read by Claude Haiku, which turns it into structured data: vendor, date,
   line items, subtotal, tax, total, and so on.
3. Plain code — not the model — checks that the numbers actually add up.
4. Anything that doesn't check out — a missing field, a number that doesn't parse, totals that
   don't reconcile, or a document that couldn't be read at all — gets flagged with a
   plain-English reason, so it's easy to find and fix.
5. Download the reviewed batch as a CSV or XLSX file.

## Key design decisions

- **The server keeps nothing.** There's no database and no blob storage. Each document is
  processed and the result is returned; nothing is kept on the server afterward, and the
  browser holds the batch in memory for as long as the tab stays open. This keeps the app free to run and means
  other people's financial documents are never stored anywhere longer than it takes to read
  them. See [ADR 0001](docs/adr/0001-stateless-server-browser-held-batch-state.md).
- **One request per document, not one for the whole batch.** This avoids hitting the hosting
  platform's request-size limit and lets each document's row appear as soon as it's ready,
  instead of the whole batch waiting on the slowest document. See
  [ADR 0002](docs/adr/0002-per-file-upload-requests.md).
- **The model never decides what counts as a problem.** Claude Haiku reports what it reads; a
  fixed set of code rules decides whether something gets flagged, using plain integer-cents
  math rather than floating-point numbers. That makes the behavior consistent and explainable
  to a non-technical reader, instead of resting on a model's own sense of how confident it is.
  See [ADR 0003](docs/adr/0003-deterministic-flags-and-money-math.md).
- **The spreadsheet export library was chosen on security grounds, not features.** The two
  more popular options both carried unresolved vulnerabilities; the one actually used still
  needed one dependency pinned directly to clear a security scan. See
  [ADR 0004](docs/adr/0004-write-excel-file-for-export.md).

## Lessons from testing with the real model

Automated tests alone did not catch every problem — a few only showed up once real documents
were run through the real Claude Haiku model instead of a stand-in:

- **The model doesn't always wrap a value the way the code expected.** Sometimes it returned a
  field as a bare string or number instead of the structured shape the rest of the app assumed,
  and the existing code was quietly discarding those as invalid — turning a field the
  model had actually read correctly into a lost value.
- **The model sometimes reports "null" as literal text, not an actual null value.** Case
  variants like "none", "n/a", and empty string showed up too, for a field it had nothing to
  report. Code that only checked for a true null missed all of these.
- **An overly cautious instruction in the prompt backfired.** A paragraph telling the model to
  report null when unsure about one specific field caused it to over-generalize that caution to
  every other field as well, returning documents that came back almost entirely blank. Removing
  that paragraph — rather than trying to word it more carefully — fixed it.
- **Hand-written fake models in tests were too well-behaved.** They always returned data in the
  exact shape the code expected, so the test suite stayed green while the real model's rougher
  edges went uncaught. The type that describes what a model call returns was loosened to reflect
  that a real response makes no shape guarantee at all, forcing every caller to normalize it
  before trusting the data.

The project's [accuracy numbers](#accuracy) below come from running the same real model against
a larger labelled set, specifically to catch this class of problem before it reaches a user. See
[`docs/model-behavior-lessons.md`](docs/model-behavior-lessons.md) for the full write-up of each
of these, with links to where each was fixed.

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

## Running it locally

```
npm install
npm run dev
```

Create a `.env` file in the project root with your own Anthropic API key, so the app can
actually extract documents:

```
ANTHROPIC_API_KEY=your-api-key-here
```

Then open http://localhost:3000.

## Checks

```
npm run lint
npm run typecheck
npm run test
npm run build
```

These are the same checks CI runs on every pull request (`.github/workflows/ci.yml`).
