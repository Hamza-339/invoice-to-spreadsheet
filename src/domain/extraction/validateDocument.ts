import { PDFDocument } from "pdf-lib";

export const ALLOWED_MIME_TYPES = new Set(["image/jpeg", "image/png", "application/pdf"]);
export const MAX_FILE_SIZE_BYTES = 4 * 1024 * 1024;
export const MAX_PDF_PAGES = 3;

export const UNSUPPORTED_FILE_TYPE_MESSAGE =
  "Unsupported file type. Only PDF, JPG, and PNG are supported.";
export const FILE_TOO_LARGE_MESSAGE = "File exceeds the 4 MB size limit.";

export interface DocumentToValidate {
  mimeType: string;
  size: number;
  data: ArrayBuffer;
}

export type ValidationResult = { ok: true } | { ok: false; error: string };

export async function validateDocument(input: DocumentToValidate): Promise<ValidationResult> {
  if (!ALLOWED_MIME_TYPES.has(input.mimeType)) {
    return { ok: false, error: UNSUPPORTED_FILE_TYPE_MESSAGE };
  }

  if (input.size > MAX_FILE_SIZE_BYTES) {
    return { ok: false, error: FILE_TOO_LARGE_MESSAGE };
  }

  if (input.mimeType === "application/pdf") {
    const pdf = await PDFDocument.load(input.data, { ignoreEncryption: true });
    if (pdf.getPageCount() > MAX_PDF_PAGES) {
      return { ok: false, error: "PDF exceeds the 3-page limit." };
    }
  }

  return { ok: true };
}
