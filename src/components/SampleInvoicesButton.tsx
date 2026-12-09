"use client";

import { useState } from "react";
import styles from "./SampleInvoicesButton.module.css";

export interface SampleInvoicesButtonProps {
  onFiles: (files: File[]) => void;
}

const SAMPLE_INVOICE_FILE_NAMES = [
  "01-northwind-office-supplies.pdf",
  "02-blue-harbor-cafe-receipt.pdf",
  "03-lighthouse-consulting.pdf",
];

const LOAD_ERROR_MESSAGE = "Could not load the sample invoices. Please try again.";

export function SampleInvoicesButton({ onFiles }: SampleInvoicesButtonProps) {
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleClick() {
    setIsLoading(true);
    setError(null);

    try {
      const files = await Promise.all(
        SAMPLE_INVOICE_FILE_NAMES.map(async (fileName) => {
          const response = await fetch(`/sample-invoices/${fileName}`);
          if (!response.ok) {
            throw new Error(LOAD_ERROR_MESSAGE);
          }
          const blob = await response.blob();
          return new File([blob], fileName, { type: "application/pdf" });
        }),
      );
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
