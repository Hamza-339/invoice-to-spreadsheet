"use client";

import { useState } from "react";
import styles from "./SampleInvoicesButton.module.css";

export interface SampleInvoicesButtonProps {
  onFiles: (files: File[]) => void;
}

export const SAMPLE_INVOICE_FILE_NAMES = [
  "01-northwind-office-supplies.pdf",
  "02-blue-harbor-cafe-receipt.pdf",
  "03-lighthouse-consulting.pdf",
];

const LOAD_ERROR_MESSAGE = "Could not load the sample invoices. Please try again.";

const PDF_HEADER = "%PDF-";

// A 2xx response doesn't guarantee a usable body - an empty 204, a proxy or
// extension that strips the payload, or a stale cache entry can all satisfy
// response.ok while handing back zero bytes. Checking the PDF magic header
// here means a bad fetch surfaces as our own error message instead of a
// confusing 500 from the server's PDF parser.
function isPdf(buffer: ArrayBuffer): boolean {
  if (buffer.byteLength < PDF_HEADER.length) return false;
  const header = new Uint8Array(buffer, 0, PDF_HEADER.length);
  return String.fromCharCode(...header) === PDF_HEADER;
}

async function fetchSampleInvoice(fileName: string): Promise<File> {
  const response = await fetch(`/sample-invoices/${fileName}`, { cache: "no-store" });
  if (!response.ok) {
    throw new Error(LOAD_ERROR_MESSAGE);
  }
  const buffer = await response.arrayBuffer();
  if (!isPdf(buffer)) {
    throw new Error(LOAD_ERROR_MESSAGE);
  }
  return new File([buffer], fileName, { type: "application/pdf" });
}

export function SampleInvoicesButton({ onFiles }: SampleInvoicesButtonProps) {
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleClick() {
    setIsLoading(true);
    setError(null);

    try {
      const files = await Promise.all(SAMPLE_INVOICE_FILE_NAMES.map(fetchSampleInvoice));
      onFiles(files);
    } catch {
      setError(LOAD_ERROR_MESSAGE);
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <div className={styles.wrapper}>
      <button type="button" className={styles.button} onClick={handleClick} disabled={isLoading}>
        {isLoading ? "Loading sample invoices…" : "Try with sample invoices"}
      </button>
      {error && <p className={styles.error}>{error}</p>}
    </div>
  );
}
