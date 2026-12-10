"use client";

import { ExportButtons } from "./ExportButtons";
import type { BatchDocument } from "../domain/batch/types";
import styles from "./SummaryBar.module.css";

export interface SummaryBarProps {
  batch: BatchDocument[];
}

interface CountStat {
  label: string;
  value: number;
  className: string;
}

function Stat({ label, value, className }: CountStat) {
  return (
    <div className={styles.stat}>
      <span key={value} className={`${styles.statValue} ${className}`}>
        {value}
      </span>
      <span className={styles.statLabel}>{label}</span>
    </div>
  );
}

export function SummaryBar({ batch }: SummaryBarProps) {
  const okCount = batch.filter((doc) => doc.status === "Ok").length;
  const flaggedCount = batch.filter((doc) => doc.status === "Flagged").length;
  const failedCount = batch.filter((doc) => doc.status === "Failed").length;

  return (
    <div className={styles.bar}>
      <div className={styles.stats}>
        <Stat label="Documents" value={batch.length} className={styles.total} />
        <Stat label="Ok" value={okCount} className={styles.ok} />
        <Stat label="Flagged" value={flaggedCount} className={styles.flagged} />
        <Stat label="Failed" value={failedCount} className={styles.failed} />
      </div>
      <div className={styles.actions}>
        <ExportButtons batch={batch} />
      </div>
    </div>
  );
}
