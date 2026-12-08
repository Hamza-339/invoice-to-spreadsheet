import { reconcileAndFlag } from "../reconciliation/reconcile";
import type { Flag, RawFields, Status } from "../reconciliation/types";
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

  const { flags, status } = reconcileAndFlag(rawFields);
  return { status, fields: rawFields, flags };
}
