import type { DocumentStatus } from "../domain/batch/types";
import styles from "./StatusBadge.module.css";

const STATUS_CLASS: Record<DocumentStatus, string> = {
  Processing: styles.processing,
  Ok: styles.ok,
  Flagged: styles.flagged,
  Failed: styles.failed,
};

function StatusIcon({ status }: { status: DocumentStatus }) {
  if (status === "Processing") {
    return <span className={styles.spinner} aria-hidden="true" />;
  }
  if (status === "Ok") {
    return (
      <span className={styles.checkIcon} aria-hidden="true">
        ✓
      </span>
    );
  }
  if (status === "Flagged") {
    return <span className={styles.dot} aria-hidden="true" />;
  }
  return (
    <span className={styles.failIcon} aria-hidden="true">
      ✕
    </span>
  );
}

export function StatusBadge({ status }: { status: DocumentStatus }) {
  return (
    <span className={`${styles.badge} ${STATUS_CLASS[status]}`}>
      <StatusIcon status={status} />
      {status}
    </span>
  );
}
