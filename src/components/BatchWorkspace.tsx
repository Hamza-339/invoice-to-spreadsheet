"use client";

import { useBatch } from "../hooks/useBatch";
import { BatchTable } from "./BatchTable";
import { ExportButtons } from "./ExportButtons";
import { SampleInvoicesButton } from "./SampleInvoicesButton";
import { UploadArea } from "./UploadArea";
import styles from "./BatchWorkspace.module.css";

export function BatchWorkspace() {
  const { batch, rejections, flaggedCount, addFiles, editField, acceptField, retryDocument } =
    useBatch();

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <h1>Invoice to Spreadsheet</h1>
        <p>Upload invoices or receipts and watch each one get extracted and checked live.</p>
        {flaggedCount > 0 && (
          <span className={styles.flaggedCount}>
            {flaggedCount} {flaggedCount === 1 ? "Document needs" : "Documents need"} review
          </span>
        )}
      </div>

      <UploadArea onFiles={addFiles} rejections={rejections} />
      <SampleInvoicesButton onFiles={addFiles} />
      <BatchTable
        batch={batch}
        onEditField={editField}
        onAcceptField={acceptField}
        onRetry={retryDocument}
      />
      <ExportButtons batch={batch} />
    </div>
  );
}
