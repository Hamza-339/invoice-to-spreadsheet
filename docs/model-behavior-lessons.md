# Lessons from testing against the real model

Notes from live Claude Haiku runs that exposed gaps no mocked test caught. Add a new entry
here the next time live-model testing uncovers something like this — don't leave it only in a
commit message, or the next person has to re-read git history to find it.

**A Field can arrive as a bare string or number, not just `{ value: ... }`.**
Real Haiku sometimes reports a header or line item Field as a bare string/number (e.g.
`"vendor": "Northwind Office Supplies"`) instead of the wrapped shape the schema describes.
`normalizeRawFields` was discarding these as malformed — turning a Field the model had actually
read correctly into a lost value. Fixed by having `normalizeTextField` accept a bare
string/number directly. See `src/domain/extraction/normalizeRawFields.ts`.

**"null" sometimes arrives as literal text, not an actual null.**
Case variants ("null", "none", "n/a", "") showed up for a Field the model had nothing to
report. Code that only checked for a true `null` missed all of these. Fixed via a shared
`NULL_LIKE_STRINGS` set that `normalizeTextField` resolves to a true null. See
`src/domain/extraction/normalizeRawFields.ts`.

**An overly cautious prompt paragraph backfired onto unrelated fields.**
A paragraph telling the model to report null for `invoiceNumber`/`currency` when unsure caused
it to over-generalize that caution to every other Field too, returning documents that came
back almost entirely blank. The fix was removing the paragraph, not wording it more carefully —
stacking hedging instructions next to each other is itself the risk. See
`src/domain/extraction/haikuModelClient.ts`.

**A model can omit a Field's key entirely, not just send `value: null`.**
`parseCurrency`, `checkCurrencyField`, and `checkOptionalField` all assumed a Field — or at
least its `.value` — was always present, crashing on `undefined.trim()`/`undefined.value` when
Haiku dropped the key altogether. Fixed by optional-chaining through the Field at every call
site that reads it (`reconcile.ts`, `buildExportRows.ts`, `BatchTable.tsx`, `batchStore.ts`).

**Hand-written fake models in tests were too well-behaved to catch any of the above.**
They always returned data in the exact shape the code expected, so the test suite stayed green
while the real model's rougher edges went uncaught — each of the three bugs above was found by
a production crash or silent bad extraction, not a test. `ModelClient.extractFields` was typed
`Promise<RawFields | null>`, asserting a shape guarantee the model never actually honored.
Changed to `Promise<unknown>`, forcing every caller through `normalizeRawFields` before
touching a Field — the type system, not test discipline, now enforces that no caller can skip
normalization. See `src/domain/extraction/types.ts`.
