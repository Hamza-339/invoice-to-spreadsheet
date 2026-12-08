import type { DocumentStatus } from "../domain/batch/types";
import styles from "./StatusBadge.module.css";

const STATUS_CLASS: Record<DocumentStatus, string> = {
  Processing: styles.processing,
  Ok: styles.ok,
  Flagged: styles.flagged,
  Failed: styles.failed,
};

export function StatusBadge({ status }: { status: DocumentStatus }) {
  return (
    <span className={`${styles.badge} ${STATUS_CLASS[status]}`}>
      <span className={styles.dot} />
      {status}
    </span>
  );
}
