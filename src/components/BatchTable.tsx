import type { BatchDocument } from "../domain/batch/types";
import type { Flag } from "../domain/reconciliation/types";
import { StatusBadge } from "./StatusBadge";
import styles from "./BatchTable.module.css";

function orDash(value: string | null) {
  return value ?? <span className={styles.muted}>—</span>;
}

const LINE_ITEM_FIELD_PATTERN = /^lineItems\[(\d+)\]\.(\w+)$/;

// Turns a raw field path like "lineItems[0].description" into a plain-English label
// ("Line item 1 description") so users never see the field key the domain layer uses.
function humanizeFieldName(field: string): string {
  const lineItemMatch = field.match(LINE_ITEM_FIELD_PATTERN);
  if (lineItemMatch) {
    const [, index, property] = lineItemMatch;
    return `Line item ${Number(index) + 1} ${property}`;
  }
  return field.charAt(0).toUpperCase() + field.slice(1);
}

function describeFlag(flag: Flag): string {
  const fieldLabel = humanizeFieldName(flag.field);
  if (flag.message.toLowerCase().startsWith(fieldLabel.toLowerCase())) {
    return flag.message;
  }
  return `${fieldLabel}: ${flag.message}`;
}

export function BatchTable({ batch }: { batch: BatchDocument[] }) {
  if (batch.length === 0) {
    return (
      <div className={styles.wrapper}>
        <p className={styles.empty}>No Documents yet. Add some above to see them processed here.</p>
      </div>
    );
  }

  return (
    <div className={styles.wrapper}>
      <table className={styles.table}>
        <thead>
          <tr>
            <th>Document</th>
            <th>Status</th>
            <th>Vendor</th>
            <th>Date</th>
            <th>Line Items</th>
            <th>Totals</th>
            <th>Flags</th>
          </tr>
        </thead>
        <tbody>
          {batch.map((doc) => (
            <tr key={doc.id}>
              <td className={styles.documentName}>{doc.name}</td>
              <td>
                <StatusBadge status={doc.status} />
              </td>
              <td>{orDash(doc.fields?.vendor.value ?? null)}</td>
              <td>{orDash(doc.fields?.date.value ?? null)}</td>
              <td>
                {doc.fields && doc.fields.lineItems.length > 0 ? (
                  <ul className={styles.lineItems}>
                    {doc.fields.lineItems.map((item, index) => (
                      <li key={index} className={styles.lineItem}>
                        <span>{orDash(item.description.value)}</span>
                        <span>{orDash(item.amount.value)}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <span className={styles.muted}>—</span>
                )}
              </td>
              <td>
                {doc.fields ? (
                  <div className={styles.totals}>
                    <span className={styles.totalsRow}>
                      <span>Subtotal</span>
                      <span>{orDash(doc.fields.subtotal.value)}</span>
                    </span>
                    <span className={styles.totalsRow}>
                      <span>Discount</span>
                      <span>{orDash(doc.fields.discount.value)}</span>
                    </span>
                    <span className={styles.totalsRow}>
                      <span>Shipping</span>
                      <span>{orDash(doc.fields.shipping.value)}</span>
                    </span>
                    <span className={styles.totalsRow}>
                      <span>Tax</span>
                      <span>{orDash(doc.fields.tax.value)}</span>
                    </span>
                    <span className={styles.totalsRow}>
                      <span>Total</span>
                      <span>{orDash(doc.fields.total.value)}</span>
                    </span>
                  </div>
                ) : (
                  <span className={styles.muted}>—</span>
                )}
              </td>
              <td>
                {doc.status === "Failed" && doc.error ? (
                  <span className={styles.flag}>{doc.error}</span>
                ) : doc.flags.length > 0 ? (
                  <ul className={styles.flags}>
                    {doc.flags.map((flag, index) => (
                      <li key={index} className={styles.flag}>
                        {describeFlag(flag)}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <span className={styles.muted}>—</span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
