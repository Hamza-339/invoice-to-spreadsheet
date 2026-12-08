"use client";

import { useRef, useState, type ChangeEvent, type DragEvent } from "react";
import { MAX_BATCH_DOCUMENTS } from "../domain/batch/limits";
import type { Rejection } from "../hooks/useBatch";
import styles from "./UploadArea.module.css";

export interface UploadAreaProps {
  onFiles: (files: File[]) => void;
  rejections: Rejection[];
}

export function UploadArea({ onFiles, rejections }: UploadAreaProps) {
  const [isDragging, setIsDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setIsDragging(false);
    onFiles(Array.from(event.dataTransfer.files));
  }

  function handleFileDialogChange(event: ChangeEvent<HTMLInputElement>) {
    if (event.target.files) {
      onFiles(Array.from(event.target.files));
    }
    event.target.value = "";
  }

  return (
    <div>
      <div
        role="button"
        tabIndex={0}
        className={`${styles.dropzone} ${isDragging ? styles.dragging : ""}`}
        onClick={() => inputRef.current?.click()}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === " ") inputRef.current?.click();
        }}
        onDragOver={(event) => {
          event.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
      >
        <span className={styles.title}>Drag and drop invoices or receipts here</span>
        <span className={styles.hint}>
          PDF, JPG, or PNG · up to 4 MB each · up to {MAX_BATCH_DOCUMENTS} Documents per Batch
        </span>
        <button type="button" className={styles.browseButton}>
          Browse files
        </button>
        <input
          ref={inputRef}
          type="file"
          multiple
          accept="application/pdf,image/jpeg,image/png"
          className={styles.visuallyHidden}
          onChange={handleFileDialogChange}
          aria-label="Choose Documents to upload"
        />
      </div>

      {rejections.length > 0 && (
        <div className={styles.rejections}>
          {rejections.map((rejection, index) => (
            <div key={`${rejection.name}-${index}`} className={styles.rejection}>
              <strong>{rejection.name}</strong>: {rejection.error}
            </div>
          ))}
        </div>
      )}

      <p className={styles.sessionNote}>
        This Batch is held in your browser only — refreshing or closing this tab will lose it.
      </p>
    </div>
  );
}
