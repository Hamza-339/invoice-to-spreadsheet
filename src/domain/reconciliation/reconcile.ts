import type {
  Flag,
  FlagReason,
  RawFields,
  RawMoneyField,
  RawTextField,
  ReconciliationResult,
} from "./types";
import { parseMoney } from "./parseMoney";
import { parseCurrency } from "./parseCurrency";

// Reconciliation checks tolerate this many cents of difference before flagging, to absorb
// benign per-line rounding noise rather than flagging every sub-cent discrepancy.
const RECONCILIATION_TOLERANCE_CENTS = 1;

const FLAG_MESSAGES: Record<FlagReason, string> = {
  required_field_missing: "This field is required but was not provided.",
  model_uncertain: "The model wasn't confident about this value.",
  parse_failure: "This value could not be read as a number.",
  subtotal_mismatch: "Line items do not add up to the printed subtotal.",
  total_mismatch: "Total does not match subtotal plus tax.",
  negative_total: "Total is negative.",
  unrecognized_currency: "This currency could not be recognized.",
};

function pushFlag(flags: Flag[], field: string, reason: FlagReason): void {
  flags.push({ field, reason, message: FLAG_MESSAGES[reason] });
}

function checkRequiredField(
  fieldName: string,
  field: RawTextField<string>,
  flags: Flag[],
): void {
  if (field.value === null) {
    pushFlag(flags, fieldName, "required_field_missing");
    return;
  }

  if (field.uncertain) {
    pushFlag(flags, fieldName, "model_uncertain");
  }
}

// Optional, unlike vendor/date - many receipts have no printed invoice number, so a missing
// one is never Flagged; only a model-uncertain value is. Accepts the whole Field being
// undefined (the model can omit the key entirely, not just report value: null) so this never
// throws - see the "entirely absent" regression tests in reconcile.test.ts.
function checkOptionalField(
  fieldName: string,
  field: RawTextField<string> | null | undefined,
  flags: Flag[],
): void {
  if (field?.value != null && field.uncertain) {
    pushFlag(flags, fieldName, "model_uncertain");
  }
}

// Required like vendor/date, but additionally normalized through parseCurrency - the same
// parser buildExportRows.ts reuses - so a currency the model reports as a symbol or a
// recognizable ISO code never gets flagged, and one neither parser recognizes always does.
// Accepts the whole Field being undefined, for the same reason as checkOptionalField above.
function checkCurrencyField(field: RawTextField<string> | null | undefined, flags: Flag[]): void {
  const value = field?.value ?? null;
  if (value === null) {
    pushFlag(flags, "currency", "required_field_missing");
    return;
  }

  if (field?.uncertain) {
    pushFlag(flags, "currency", "model_uncertain");
  }

  if (parseCurrency(value) === null) {
    pushFlag(flags, "currency", "unrecognized_currency");
  }
}

// Parses a money Field, flagging model-uncertain and parse-failure cases. A null value is
// either required (flagged, `blocked: true`) or defaulted to `defaultWhenNull` (e.g. 0 for
// optional fields like discount) depending on the caller's choice of default.
function parseMoneyField(
  fieldName: string,
  field: RawMoneyField,
  flags: Flag[],
  defaultWhenNull: number | null,
): { value: number | null; blocked: boolean } {
  if (field.value === null) {
    if (defaultWhenNull === null) {
      pushFlag(flags, fieldName, "required_field_missing");
      return { value: null, blocked: true };
    }
    return { value: defaultWhenNull, blocked: false };
  }

  if (field.uncertain) {
    pushFlag(flags, fieldName, "model_uncertain");
  }

  const parsed = parseMoney(field.value);
  if (parsed === null) {
    pushFlag(flags, fieldName, "parse_failure");
    return { value: null, blocked: true };
  }

  return { value: parsed, blocked: false };
}

export function reconcileAndFlag(fields: RawFields): ReconciliationResult {
  const flags: Flag[] = [];

  checkRequiredField("vendor", fields.vendor, flags);
  checkOptionalField("invoiceNumber", fields.invoiceNumber, flags);
  checkRequiredField("date", fields.date, flags);
  checkCurrencyField(fields.currency, flags);

  const lineItemAmounts = fields.lineItems.map((item, index) => {
    checkRequiredField(`lineItems[${index}].description`, item.description, flags);
    return parseMoneyField(`lineItems[${index}].amount`, item.amount, flags, null);
  });
  const lineItemsParsed = lineItemAmounts.every((amount) => !amount.blocked);
  const computedSubtotal = lineItemsParsed
    ? lineItemAmounts.reduce((sum, amount) => sum + amount.value!, 0)
    : null;

  const subtotal = parseMoneyField("subtotal", fields.subtotal, flags, null);
  const declaredSubtotal = subtotal.blocked ? null : subtotal.value;
  const discount = parseMoneyField("discount", fields.discount, flags, 0);
  // The model sometimes reports a discount as a negative number (the reduction already
  // signed); normalize to a positive deduction so it isn't subtracted twice.
  const discountValue = discount.value === null ? null : Math.abs(discount.value);
  const shipping = parseMoneyField("shipping", fields.shipping, flags, 0);
  const tax = parseMoneyField("tax", fields.tax, flags, 0);
  const total = parseMoneyField("total", fields.total, flags, null);
  const declaredTotal = total.blocked ? null : total.value;

  if (
    computedSubtotal !== null &&
    declaredSubtotal !== null &&
    Math.abs(computedSubtotal - declaredSubtotal) > RECONCILIATION_TOLERANCE_CENTS
  ) {
    pushFlag(flags, "subtotal", "subtotal_mismatch");
  }

  // The total check always reconciles against the printed subtotal, not the line items sum,
  // so a line-items/subtotal mismatch is only ever flagged once (on the subtotal).
  const baseSubtotal = declaredSubtotal ?? computedSubtotal;
  const canComputeExpectedTotal =
    baseSubtotal !== null && !discount.blocked && !shipping.blocked && !tax.blocked;

  const expectedTotal = canComputeExpectedTotal
    ? baseSubtotal - discountValue! + shipping.value! + tax.value!
    : null;

  if (
    expectedTotal !== null &&
    declaredTotal !== null &&
    Math.abs(expectedTotal - declaredTotal) > RECONCILIATION_TOLERANCE_CENTS
  ) {
    pushFlag(flags, "total", "total_mismatch");
  }

  if (declaredTotal !== null && declaredTotal < 0) {
    pushFlag(flags, "total", "negative_total");
  }

  return {
    totals: { lineItemsSubtotal: computedSubtotal, total: expectedTotal },
    flags,
    status: flags.length > 0 ? "Flagged" : "Ok",
  };
}
