"use client";

import { useBatch } from "../hooks/useBatch";
import { BatchTable } from "./BatchTable";
import { SampleInvoicesButton } from "./SampleInvoicesButton";
import { SummaryBar } from "./SummaryBar";
import { UploadArea } from "./UploadArea";
import styles from "./BatchWorkspace.module.css";

export function BatchWorkspace() {
  const { batch, rejections, addFiles, editField, acceptField, retryDocument } = useBatch();

  return (
    <div className={styles.page}>
      <div className={styles.hero}>
        <h1 className={styles.heroTitle}>Invoice to Spreadsheet</h1>
        <p className={styles.heroTagline}>
          Drop in your invoices and receipts — get back one clean spreadsheet, no manual typing.
        </p>
      </div>

      <UploadArea onFiles={addFiles} rejections={rejections} />
      <SampleInvoicesButton onFiles={addFiles} />
      <SummaryBar batch={batch} />
      <BatchTable
        batch={batch}
        onEditField={editField}
        onAcceptField={acceptField}
        onRetry={retryDocument}
      />
    </div>
  );
}
