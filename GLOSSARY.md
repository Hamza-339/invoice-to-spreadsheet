# Invoice to Spreadsheet

A web app that extracts structured data from a batch of invoice/receipt documents, validates the arithmetic, flags anything uncertain for human review, and exports the reviewed data as a spreadsheet.

## Language

**Batch**:
A set of documents uploaded together in a single run, bounded by count and file-size limits to control cost.
_Avoid_: Upload, job, session

**Document**:
A single uploaded file (PDF, JPG, or PNG) representing one invoice or receipt.
_Avoid_: File, upload (as a noun for the thing itself)

**Extraction**:
The process of having Claude Haiku (vision) read a Document and return structured Fields per a defined JSON schema.
_Avoid_: Parsing, OCR

**Field**:
A single structured data point produced by Extraction (e.g. vendor, date, line item amount, total).

**Invoice Number**:
The invoice/receipt number printed on a Document, reported exactly as printed. Optional, unlike vendor and date - many receipts have none, so a missing one is never Flagged.

**Currency**:
The Document's currency, reported by the model as printed (a symbol or an ISO code) and normalized to its ISO 4217 code (e.g. "$" and "USD" both normalize to USD) by the same parser Reconciliation Check uses to Flag one neither a known symbol nor a recognizable code.

**Reconciliation Check**:
A deterministic, code-based arithmetic validation run after Extraction: line items sum to the subtotal, and subtotal minus discount plus shipping plus tax equals the total. The model never performs this check; code does. Tolerates up to 1 cent of difference before flagging a mismatch, to absorb benign per-line rounding noise.
_Avoid_: Validation (too generic), verification

**Flag**:
A marker on a Field indicating it needs human attention, carrying a Flag Reason. Triggered by a required Field being null, the model marking a Field uncertain, a value failing to parse, a Reconciliation Check failing, or a total coming out negative.
_Avoid_: Error, warning

**Flag Reason**:
The plain-English explanation shown alongside a Flag (e.g. "This field is required but was not provided.", "The model wasn't confident about this value.", "This value could not be read as a number.", "This currency could not be recognized.", "Line items do not add up to the printed subtotal.", "Total does not match subtotal plus tax.", "Total is negative."). Always a complete sentence, never a raw field path.

**Status**:
The current state of a Document within a Batch: Processing, Ok, Flagged, or Failed.

**Failed**:
A Document Status meaning Extraction could not produce usable data at all (unreadable, wrong file type, not an invoice). Distinct from Flagged. Excluded from Export by default.

**Retry**:
A manual, user-triggered action that resubmits a Failed Document for Extraction again. Never automatic.

**Line Item**:
A single purchased item or service listed within a Document, distinct from the Document-level totals (subtotal, tax, total).

**Review**:
The human step of inspecting Flagged Fields in the browser table and correcting or accepting them before Export.

**Export**:
The user-triggered action of downloading a Batch's reviewed data as a CSV or XLSX file.

**Eval**:
The offline measurement process run against 30–50 labelled, synthetic-or-public invoices, scoring field accuracy, mismatch detection, and flag rate. The set includes invoices with deliberate defects (wrong total, line items that don't add up, missing tax, a blurry photo) so mismatch detection and flag rate are measured, not just field accuracy. Distinct from the small demo sample set shown in the "Try with sample invoices" button, which is chosen for visual variety rather than ground-truth coverage.
_Avoid_: Test set (reserve for unit/integration tests), fixtures (when referring to the labelled set as a whole)

**Sample Invoice**:
One of a handful of synthetic-or-public invoices built into the app for the "Try with sample invoices" button. Processed through the real pipeline, same as any upload. Never real customer data.
