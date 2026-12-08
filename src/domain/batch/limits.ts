import {
  ALLOWED_MIME_TYPES,
  FILE_TOO_LARGE_MESSAGE,
  MAX_FILE_SIZE_BYTES,
  UNSUPPORTED_FILE_TYPE_MESSAGE,
} from "../extraction/validateDocument";

export const MAX_BATCH_DOCUMENTS = 10;

export interface FileToCheck {
  name: string;
  type: string;
  size: number;
}

export type FileCheckResult = { ok: true } | { ok: false; error: string };

export function checkFile(file: FileToCheck, existingCount: number): FileCheckResult {
  if (existingCount >= MAX_BATCH_DOCUMENTS) {
    return {
      ok: false,
      error: `Batch is full. Up to ${MAX_BATCH_DOCUMENTS} Documents are allowed.`,
    };
  }

  if (!ALLOWED_MIME_TYPES.has(file.type)) {
    return { ok: false, error: UNSUPPORTED_FILE_TYPE_MESSAGE };
  }

  if (file.size > MAX_FILE_SIZE_BYTES) {
    return { ok: false, error: FILE_TOO_LARGE_MESSAGE };
  }

  return { ok: true };
}
