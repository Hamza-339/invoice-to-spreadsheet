import type {
  Flag,
  FlagReason,
  RawFields,
  RawMoneyField,
  RawTextField,
  ReconciliationResult,
} from "./types";

const MONEY_PATTERN = /^-?\d+(\.\d{2})?$/;

// Reconciliation checks tolerate this many cents of difference before flagging, to absorb
// benign per-line rounding noise rather than flagging every sub-cent discrepancy.
const RECONCILIATION_TOLERANCE_CENTS = 1;

const FLAG_MESSAGES: Record<FlagReason, string> = {
  required_field_missing: "required field missing",
  model_uncertain: "model uncertain",
  parse_failure: "failed to parse",
  reconciliation_mismatch: "reconciliation mismatch",
  negative_total: "negative total",
};

function pushFlag(flags: Flag[], field: string, reason: FlagReason): void {
  flags.push({ field, reason, message: FLAG_MESSAGES[reason] });
}

function parseMoney(value: string): number | null {
  if (!MONEY_PATTERN.test(value)) return null;
  const negative = value.startsWith("-");
  const unsigned = negative ? value.slice(1) : value;
  const [whole, fraction = "00"] = unsigned.split(".");
  const cents = Number(whole) * 100 + Number(fraction);
  return negative ? -cents : cents;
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
  checkRequiredField("date", fields.date, flags);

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
  const shipping = parseMoneyField("shipping", fields.shipping, flags, 0);
  const tax = parseMoneyField("tax", fields.tax, flags, 0);
  const total = parseMoneyField("total", fields.total, flags, null);
  const declaredTotal = total.blocked ? null : total.value;

  if (
    computedSubtotal !== null &&
    declaredSubtotal !== null &&
    Math.abs(computedSubtotal - declaredSubtotal) > RECONCILIATION_TOLERANCE_CENTS
  ) {
    pushFlag(flags, "subtotal", "reconciliation_mismatch");
  }

  const baseSubtotal = computedSubtotal ?? declaredSubtotal;
  const canComputeExpectedTotal =
    baseSubtotal !== null && !discount.blocked && !shipping.blocked && !tax.blocked;

  const expectedTotal = canComputeExpectedTotal
    ? baseSubtotal - discount.value! + shipping.value! + tax.value!
    : null;

  if (
    expectedTotal !== null &&
    declaredTotal !== null &&
    Math.abs(expectedTotal - declaredTotal) > RECONCILIATION_TOLERANCE_CENTS
  ) {
    pushFlag(flags, "total", "reconciliation_mismatch");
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
