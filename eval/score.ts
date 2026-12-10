import { parseCurrency } from "../src/domain/reconciliation/parseCurrency";
import { parseMoney } from "../src/domain/reconciliation/parseMoney";
import type { Flag, FlagReason, RawFields, Status } from "../src/domain/reconciliation/types";

export interface FixtureFields {
  vendor: string;
  invoiceNumber: string | null;
  date: string;
  currency: string;
  lineItems: { description: string; amountCents: number }[];
  subtotalCents: number;
  discountCents: number;
  shippingCents: number;
  taxCents: number;
  totalCents: number;
}

export type Defect = "none" | "wrong_total" | "lineitems_dont_add_up" | "missing_tax" | "degraded_capture";

export interface FixtureGroundTruth {
  fileName: string;
  mimeType: string;
  defect: Defect;
  expectedMismatchFlagReason: FlagReason | null;
  fields: FixtureFields;
}

export interface ExtractionOutcomeForScoring {
  status: Status;
  fields: RawFields | null;
  flags: Flag[];
}

export const SCORED_FIELD_NAMES = [
  "vendor",
  "invoiceNumber",
  "date",
  "currency",
  "lineItemsSubtotal",
  "discount",
  "shipping",
  "tax",
  "total",
] as const;

export type ScoredFieldName = (typeof SCORED_FIELD_NAMES)[number];

export interface FixtureScore {
  fileName: string;
  status: Status;
  fieldMatches: Record<ScoredFieldName, boolean>;
  mismatchExpected: boolean;
  mismatchDetected: boolean;
}

export interface EvalReport {
  fixtureCount: number;
  fieldAccuracy: Record<ScoredFieldName, number>;
  overallFieldAccuracy: number;
  mismatchDetectionRate: number;
  flagRate: number;
}

function textMatches(expected: string | null, actual: string | null | undefined): boolean {
  const normalizedActual = actual ?? null;
  if (expected === null || normalizedActual === null) return expected === normalizedActual;
  return expected.trim().toLowerCase() === normalizedActual.trim().toLowerCase();
}

function currencyMatches(expectedPrinted: string, actual: string | null | undefined): boolean {
  if (actual == null) return false;
  return parseCurrency(actual) === parseCurrency(expectedPrinted);
}

// Discount/shipping/tax are optional, per reconcile.ts: a Document that prints none of them
// reports a null value, which reconciliation treats as zero. A null extracted value here is
// therefore the CORRECT reading of a ground truth of 0, not a missing answer - matching that
// same convention (see "Normalization must stay in sync with reconcile.ts" in
// CODING_STANDARDS.md) so this scorer doesn't mark a correctly-read "no discount line" wrong.
function optionalMoneyMatches(expectedCents: number, actual: string | null | undefined): boolean {
  if (actual == null) return expectedCents === 0;
  const parsed = parseMoney(actual);
  return parsed !== null && parsed === expectedCents;
}

// Discount specifically: some invoices print the discount already negated, and the model
// reports it exactly as printed - reconcile.ts takes Math.abs() before using it (see its
// "discount sign" comment), so the scorer must apply the same normalization or it would mark
// a correctly-read negative discount as wrong.
function discountMatches(expectedCents: number, actual: string | null | undefined): boolean {
  if (actual == null) return expectedCents === 0;
  const parsed = parseMoney(actual);
  return parsed !== null && Math.abs(parsed) === expectedCents;
}

// Subtotal and total are required Fields - a null extracted value is never a correct answer.
function requiredMoneyMatches(expectedCents: number, actual: string | null | undefined): boolean {
  if (actual == null) return false;
  const parsed = parseMoney(actual);
  return parsed !== null && parsed === expectedCents;
}

function lineItemsSubtotalMatches(groundTruth: FixtureGroundTruth, fields: RawFields): boolean {
  const expected = groundTruth.fields.lineItems.reduce((sum, item) => sum + item.amountCents, 0);
  const actual = fields.lineItems.reduce((sum, item) => {
    const parsed = item.amount.value == null ? null : parseMoney(item.amount.value);
    return parsed === null ? sum : sum + parsed;
  }, 0);
  return actual === expected;
}

export function scoreFixture(
  groundTruth: FixtureGroundTruth,
  outcome: ExtractionOutcomeForScoring,
): FixtureScore {
  const fields = outcome.fields;

  const fieldMatches: Record<ScoredFieldName, boolean> = fields
    ? {
        vendor: textMatches(groundTruth.fields.vendor, fields.vendor.value),
        invoiceNumber: textMatches(groundTruth.fields.invoiceNumber, fields.invoiceNumber.value),
        date: textMatches(groundTruth.fields.date, fields.date.value),
        currency: currencyMatches(groundTruth.fields.currency, fields.currency.value),
        lineItemsSubtotal: lineItemsSubtotalMatches(groundTruth, fields),
        discount: discountMatches(groundTruth.fields.discountCents, fields.discount.value),
        shipping: optionalMoneyMatches(groundTruth.fields.shippingCents, fields.shipping.value),
        tax: optionalMoneyMatches(groundTruth.fields.taxCents, fields.tax.value),
        total: requiredMoneyMatches(groundTruth.fields.totalCents, fields.total.value),
      }
    : {
        vendor: false,
        invoiceNumber: false,
        date: false,
        currency: false,
        lineItemsSubtotal: false,
        discount: false,
        shipping: false,
        tax: false,
        total: false,
      };

  const mismatchExpected = groundTruth.expectedMismatchFlagReason !== null;
  const mismatchDetected =
    mismatchExpected &&
    outcome.flags.some((flag) => flag.reason === groundTruth.expectedMismatchFlagReason);

  return {
    fileName: groundTruth.fileName,
    status: outcome.status,
    fieldMatches,
    mismatchExpected,
    mismatchDetected,
  };
}

export function aggregateScores(scores: FixtureScore[]): EvalReport {
  const fixtureCount = scores.length;

  const fieldAccuracy = Object.fromEntries(
    SCORED_FIELD_NAMES.map((name) => [
      name,
      fixtureCount === 0 ? 0 : scores.filter((s) => s.fieldMatches[name]).length / fixtureCount,
    ]),
  ) as Record<ScoredFieldName, number>;

  const totalFieldChecks = fixtureCount * SCORED_FIELD_NAMES.length;
  const totalFieldMatches = scores.reduce(
    (sum, s) => sum + SCORED_FIELD_NAMES.filter((name) => s.fieldMatches[name]).length,
    0,
  );

  const withMismatchExpected = scores.filter((s) => s.mismatchExpected);
  // Vacuously 1 when no fixture has an injected arithmetic defect - there is nothing to miss,
  // so this is never read as "detection worked" on its own; pair it with fixtureCount / the
  // defect breakdown when reporting.
  const mismatchDetectionRate =
    withMismatchExpected.length === 0
      ? 1
      : withMismatchExpected.filter((s) => s.mismatchDetected).length / withMismatchExpected.length;

  const flagRate = fixtureCount === 0 ? 0 : scores.filter((s) => s.status !== "Ok").length / fixtureCount;

  return {
    fixtureCount,
    fieldAccuracy,
    overallFieldAccuracy: totalFieldChecks === 0 ? 0 : totalFieldMatches / totalFieldChecks,
    mismatchDetectionRate,
    flagRate,
  };
}
