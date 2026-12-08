import type { RawFields } from "../reconciliation/types";

export interface ExtractionInput {
  data: ArrayBuffer;
  mimeType: string;
}

export interface ModelClient {
  // Returns null when the Document can't produce usable Fields at all
  // (unreadable, wrong file type, not an invoice).
  extractFields(input: ExtractionInput): Promise<RawFields | null>;
}
