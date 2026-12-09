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
  let rawResponse: unknown;
  try {
    rawResponse = await modelClient.extractFields(input);
  } catch (error) {
    throw new ModelCallError(error);
  }

  if (rawResponse === null) {
    return { status: "Failed", fields: null, flags: [] };
  }

  // ModelClient.extractFields returns unknown, not RawFields - the model's actual response
  // doesn't reliably match that shape (see normalizeRawFields.ts for the failure modes a real
  // response has hit). Normalize once here, at the boundary, so reconciliation and everything
  // downstream (export, the Review table) can trust RawFields rather than each guarding
  // against a Field being missing or malformed.
  const fields = normalizeRawFields(rawResponse);
  const { flags, status } = reconcileAndFlag(fields);
  return { status, fields, flags };
}
