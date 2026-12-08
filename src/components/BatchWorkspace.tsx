"use client";

import { useBatch } from "../hooks/useBatch";
import { BatchTable } from "./BatchTable";
import { UploadArea } from "./UploadArea";
import styles from "./BatchWorkspace.module.css";

export function BatchWorkspace() {
  const { batch, rejections, addFiles } = useBatch();

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <h1>Invoice to Spreadsheet</h1>
        <p>Upload invoices or receipts and watch each one get extracted and checked live.</p>
      </div>

      <UploadArea onFiles={addFiles} rejections={rejections} />
      <BatchTable batch={batch} />
    </div>
  );
}
