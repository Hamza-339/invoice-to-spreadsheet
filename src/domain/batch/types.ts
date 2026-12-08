import type { Flag, RawFields, Status } from "../reconciliation/types";

export type DocumentStatus = "Processing" | Status;

export interface BatchDocument {
  id: string;
  name: string;
  status: DocumentStatus;
  fields: RawFields | null;
  flags: Flag[];
  error: string | null;
}
