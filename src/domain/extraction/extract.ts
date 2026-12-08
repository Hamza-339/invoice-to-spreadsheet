import { reconcileAndFlag } from "../reconciliation/reconcile";
import type { Flag, RawFields, Status } from "../reconciliation/types";
import type { ExtractionInput, ModelClient } from "./types";

export interface ExtractionOutcome {
  status: Status;
  fields: RawFields | null;
  flags: Flag[];
}

export async function extractDocument(
  modelClient: ModelClient,
  input: ExtractionInput,
): Promise<ExtractionOutcome> {
  const rawFields = await modelClient.extractFields(input);

  if (rawFields === null) {
    return { status: "Failed", fields: null, flags: [] };
  }

  const { flags, status } = reconcileAndFlag(rawFields);
  return { status, fields: rawFields, flags };
}
