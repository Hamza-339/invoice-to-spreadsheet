import { checkFile, type FileToCheck } from "./limits";
import type { BatchDocument } from "./types";
import type { Flag, RawFields, Status } from "../reconciliation/types";

export interface AddDocumentsResult<F extends FileToCheck> {
  batch: BatchDocument[];
  accepted: { id: string; file: F }[];
  rejections: { name: string; error: string }[];
}

export function addDocuments<F extends FileToCheck>(
  batch: BatchDocument[],
  files: F[],
): AddDocumentsResult<F> {
  const accepted: { id: string; file: F }[] = [];
  const rejections: { name: string; error: string }[] = [];
  const added: BatchDocument[] = [];

  for (const file of files) {
    const check = checkFile(file, batch.length + added.length);
    if (!check.ok) {
      rejections.push({ name: file.name, error: check.error });
      continue;
    }

    const id = crypto.randomUUID();
    added.push({ id, name: file.name, status: "Processing", fields: null, flags: [], error: null });
    accepted.push({ id, file });
  }

  return { batch: [...batch, ...added], accepted, rejections };
}

export type ResolveOutcome =
  | { kind: "success"; status: Status; fields: RawFields | null; flags: Flag[] }
  | { kind: "error"; message: string };

export function resolveDocument(
  batch: BatchDocument[],
  id: string,
  outcome: ResolveOutcome,
): BatchDocument[] {
  return batch.map((doc) => {
    if (doc.id !== id) return doc;

    if (outcome.kind === "error") {
      return { ...doc, status: "Failed", fields: null, flags: [], error: outcome.message };
    }

    return {
      ...doc,
      status: outcome.status,
      fields: outcome.fields,
      flags: outcome.flags,
      error:
        outcome.status === "Failed"
          ? "Could not read this Document (unreadable, wrong file type, or not an invoice)."
          : null,
    };
  });
}
