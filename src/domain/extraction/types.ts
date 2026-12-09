export interface ExtractionInput {
  data: ArrayBuffer;
  mimeType: string;
}

export interface ModelClient {
  // Returns null when the Document can't produce usable Fields at all
  // (unreadable, wrong file type, not an invoice). Otherwise `unknown`, not RawFields - a
  // real model response has repeatedly violated that shape (an absent key, a bare string in
  // place of { value }, the literal text "null"), so the type no longer claims a guarantee
  // the model doesn't keep. normalizeRawFields (see extract.ts) is the only place allowed to
  // turn this into a trustworthy RawFields.
  extractFields(input: ExtractionInput): Promise<unknown>;
}
