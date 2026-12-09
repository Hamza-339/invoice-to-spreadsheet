export type FlagReason =
  | "required_field_missing"
  | "model_uncertain"
  | "parse_failure"
  | "unrecognized_currency"
  | "subtotal_mismatch"
  | "total_mismatch"
  | "negative_total";

export type Status = "Ok" | "Flagged" | "Failed";

export interface RawTextField<T> {
  value: T | null;
  uncertain?: boolean;
}

// Money fields arrive from the model as raw decimal strings (e.g. "12.34"), not numbers -
// parsing them into integer minor units (cents) is this module's job, per ADR 0003.
export type RawMoneyField = RawTextField<string>;

export interface RawLineItem {
  description: RawTextField<string>;
  amount: RawMoneyField;
}

export interface RawFields {
  vendor: RawTextField<string>;
  invoiceNumber: RawTextField<string>;
  date: RawTextField<string>;
  // Reported as printed (a symbol or an ISO code) - normalized to an ISO 4217 code by
  // parseCurrency, the same parser reconcile.ts uses to flag an unrecognized one.
  currency: RawTextField<string>;
  lineItems: RawLineItem[];
  subtotal: RawMoneyField;
  discount: RawMoneyField;
  shipping: RawMoneyField;
  tax: RawMoneyField;
  total: RawMoneyField;
}

export interface Flag {
  field: string;
  reason: FlagReason;
  message: string;
}

export interface Totals {
  lineItemsSubtotal: number | null;
  total: number | null;
}

export interface ReconciliationResult {
  totals: Totals;
  flags: Flag[];
  // This function only ever produces "Ok" or "Flagged" - "Failed" is reserved for the
  // extraction endpoint (a later ticket) when Extraction itself produces nothing usable.
  status: Status;
}
