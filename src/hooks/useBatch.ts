"use client";

import { useCallback, useEffect, useRef, useState, type Dispatch, type SetStateAction } from "react";
import {
  acceptField,
  addDocuments,
  countFlagged,
  editField,
  resolveDocument,
  retryDocument,
} from "../domain/batch/batchStore";
import type { BatchDocument } from "../domain/batch/types";

export interface Rejection {
  name: string;
  error: string;
}

async function extractOne(id: string, file: File, setBatch: Dispatch<SetStateAction<BatchDocument[]>>) {
  try {
    const formData = new FormData();
    formData.set("file", file, file.name);

    const response = await fetch("/api/extract", { method: "POST", body: formData });

    if (!response.ok) {
      const body = (await response.json().catch(() => null)) as { error?: string } | null;
      const message = body?.error ?? `Request failed with status ${response.status}.`;
      setBatch((current) => resolveDocument(current, id, { kind: "error", message }));
      return;
    }

    const outcome = await response.json();
    setBatch((current) =>
      resolveDocument(current, id, {
        kind: "success",
        status: outcome.status,
        fields: outcome.fields,
        flags: outcome.flags,
      }),
    );
  } catch {
    setBatch((current) =>
      resolveDocument(current, id, {
        kind: "error",
        message: "Network error. Could not reach the server.",
      }),
    );
  }
}

export function useBatch() {
  const [batch, setBatch] = useState<BatchDocument[]>([]);
  const [rejections, setRejections] = useState<Rejection[]>([]);
  const batchRef = useRef(batch);
  // Retained so a Failed Document's original File can be resubmitted on Retry.
  const filesRef = useRef(new Map<string, File>());

  useEffect(() => {
    batchRef.current = batch;
  }, [batch]);

  const addFiles = useCallback((files: File[]) => {
    const result = addDocuments(batchRef.current, files);
    setRejections(result.rejections);
    setBatch(result.batch);

    for (const { id, file } of result.accepted) {
      filesRef.current.set(id, file);
      void extractOne(id, file, setBatch);
    }
  }, []);

  const edit = useCallback((documentId: string, fieldPath: string, value: string) => {
    setBatch((current) => editField(current, documentId, fieldPath, value));
  }, []);

  const accept = useCallback((documentId: string, fieldPath: string) => {
    setBatch((current) => acceptField(current, documentId, fieldPath));
  }, []);

  // Retry is only ever triggered by this explicit call, never automatically.
  const retry = useCallback((documentId: string) => {
    const document = batchRef.current.find((doc) => doc.id === documentId);
    const file = filesRef.current.get(documentId);
    if (!document || document.status !== "Failed" || !file) return;

    setBatch((current) => retryDocument(current, documentId));
    void extractOne(documentId, file, setBatch);
  }, []);

  return {
    batch,
    rejections,
    flaggedCount: countFlagged(batch),
    addFiles,
    editField: edit,
    acceptField: accept,
    retryDocument: retry,
  };
}
