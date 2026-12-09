import { reconcileAndFlag } from "../reconciliation/reconcile";
import type { Flag, RawFields, Status } from "../reconciliation/types";
import { normalizeRawFields } from "./normalizeRawFields";
import type { ExtractionInput, ModelClient } from "./types";

export interface ExtractionOutcome {
  status: Status;
  fields: RawFields | null;
  flags: Flag[];
}

// Distinguishes a ModelClient failure (an upstream dependency problem, worth reporting to the
// user as "try again") from a bug in our own reconciliation code, which should surface as a
// genuine unhandled error rather than being mislabeled as an upstream outage.
export class ModelCallError extends Error {
  constructor(cause: unknown) {
    super("Model call failed");
    this.cause = cause;
  }
}

export async function extractDocument(
  modelClient: ModelClient,
  input: ExtractionInput,
): Promise<ExtractionOutcome> {
  let rawFields: RawFields | null;
  try {
    rawFields = await modelClient.extractFields(input);
  } catch (error) {
    throw new ModelCallError(error);
  }

  if (rawFields === null) {
    return { status: "Failed", fields: null, flags: [] };
  }

  // The model's actual response doesn't reliably match the RawFields shape ModelClient
  // promises - normalize once here, at the boundary, so reconciliation and everything
  // downstream (export, the Review table) can trust the shape rather than each guarding
  // against a Field being missing or malformed.
  const fields = normalizeRawFields(rawFields);
  const { flags, status } = reconcileAndFlag(fields);
  return { status, fields, flags };
}
