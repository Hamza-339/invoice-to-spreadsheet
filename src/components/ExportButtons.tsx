"use client";

import { useState } from "react";
import { buildExportRows } from "../domain/export/buildExportRows";
import { toCsv } from "../domain/export/toCsv";
import type { BatchDocument } from "../domain/batch/types";
import styles from "./ExportButtons.module.css";

function downloadBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.click();
  URL.revokeObjectURL(url);
}

export interface ExportButtonsProps {
  batch: BatchDocument[];
}

export function ExportButtons({ batch }: ExportButtonsProps) {
  const [isExportingXlsx, setIsExportingXlsx] = useState(false);
  const rows = buildExportRows(batch);
  const isEmpty = rows.documents.length === 0;

  function handleExportCsv() {
    const blob = new Blob([toCsv(rows.documents)], { type: "text/csv;charset=utf-8" });
    downloadBlob(blob, "invoices.csv");
  }

  async function handleExportXlsx() {
    setIsExportingXlsx(true);
    try {
      // Loaded only when Export is actually clicked, so the XLSX writer never ships in
      // the main bundle.
      const [{ default: writeXlsxFile }, { toXlsxSheets }] = await Promise.all([
        import("write-excel-file/browser"),
        import("../domain/export/toXlsxSheets"),
      ]);
      await writeXlsxFile(toXlsxSheets(rows)).toFile("invoices.xlsx");
    } finally {
      setIsExportingXlsx(false);
    }
  }

  return (
    <div className={styles.exportButtons}>
      <button type="button" className={styles.button} onClick={handleExportCsv} disabled={isEmpty}>
        Export CSV
      </button>
      <button
        type="button"
        className={styles.button}
        onClick={handleExportXlsx}
        disabled={isEmpty || isExportingXlsx}
      >
        {isExportingXlsx ? "Exporting…" : "Export XLSX"}
      </button>
    </div>
  );
}
