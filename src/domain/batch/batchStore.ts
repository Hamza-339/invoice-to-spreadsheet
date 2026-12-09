import { checkFile, type FileToCheck } from "./limits";
import type { BatchDocument } from "./types";
import { reconcileAndFlag } from "../reconciliation/reconcile";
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

const LINE_ITEM_FIELD_PATTERN = /^lineItems\[(\d+)\]\.(description|amount)$/;
const SIMPLE_FIELD_NAMES = [
  "vendor",
  "invoiceNumber",
  "date",
  "currency",
  "subtotal",
  "discount",
  "shipping",
  "tax",
  "total",
] as const;
type SimpleFieldName = (typeof SIMPLE_FIELD_NAMES)[number];

type FieldSlot =
  | { kind: "lineItem"; index: number; part: "description" | "amount" }
  | { kind: "simple"; name: SimpleFieldName };

// Resolves a field-path string ("vendor", "lineItems[0].amount") - the same convention
// Flag.field already uses - to the slot it addresses, shared by the getter and setter below
// so the path format is parsed in exactly one place.
function resolveFieldSlot(fieldPath: string): FieldSlot | null {
  const lineItemMatch = fieldPath.match(LINE_ITEM_FIELD_PATTERN);
  if (lineItemMatch) {
    return {
      kind: "lineItem",
      index: Number(lineItemMatch[1]),
      part: lineItemMatch[2] as "description" | "amount",
    };
  }

  if ((SIMPLE_FIELD_NAMES as readonly string[]).includes(fieldPath)) {
    return { kind: "simple", name: fieldPath as SimpleFieldName };
  }

  return null;
}

// Applies a Review edit to one Field. Replacing the value with a fresh `{ value }` drops any
// `uncertain` flag the model set, since the user has now confirmed it themselves.
function setFieldValue(fields: RawFields, fieldPath: string, value: string): RawFields {
  const slot = resolveFieldSlot(fieldPath);
  if (!slot) return fields;

  if (slot.kind === "lineItem") {
    const lineItems = fields.lineItems.map((item, i) =>
      i === slot.index ? { ...item, [slot.part]: { value } } : item,
    );
    return { ...fields, lineItems };
  }

  return { ...fields, [slot.name]: { value } };
}

function getFieldValue(fields: RawFields, fieldPath: string): string | null {
  const slot = resolveFieldSlot(fieldPath);
  if (!slot) return null;

  if (slot.kind === "lineItem") {
    return fields.lineItems[slot.index]?.[slot.part].value ?? null;
  }

  return fields[slot.name]?.value ?? null;
}

export function editField(
  batch: BatchDocument[],
  documentId: string,
  fieldPath: string,
  value: string,
): BatchDocument[] {
  return batch.map((doc) => {
    if (doc.id !== documentId || doc.fields === null) return doc;

    const fields = setFieldValue(doc.fields, fieldPath, value);
    const { status, flags } = reconcileAndFlag(fields);
    return { ...doc, fields, status, flags };
  });
}

// Accepting a Flag only ever re-affirms a Field's current value - it can't supply a missing
// one or change a number that genuinely doesn't reconcile. So it only ever resolves a
// model-uncertain Flag; every other reason needs an actual edit to clear.
export function isAcceptable(flag: Flag): boolean {
  return flag.reason === "model_uncertain";
}

// Accepting a Flagged Field as-is re-affirms its current value through the same edit path,
// which is enough to clear a model-uncertain Flag; a Field that's still null has nothing to
// re-affirm, so it's left for the user to fill in instead.
export function acceptField(
  batch: BatchDocument[],
  documentId: string,
  fieldPath: string,
): BatchDocument[] {
  const doc = batch.find((candidate) => candidate.id === documentId);
  if (!doc || doc.fields === null) return batch;

  const currentValue = getFieldValue(doc.fields, fieldPath);
  if (currentValue === null) return batch;

  return editField(batch, documentId, fieldPath, currentValue);
}

export function retryDocument(batch: BatchDocument[], documentId: string): BatchDocument[] {
  return batch.map((doc) =>
    doc.id === documentId && doc.status === "Failed"
      ? { ...doc, status: "Processing", fields: null, flags: [], error: null }
      : doc,
  );
}

export function countFlagged(batch: BatchDocument[]): number {
  return batch.filter((doc) => doc.status === "Flagged").length;
}
