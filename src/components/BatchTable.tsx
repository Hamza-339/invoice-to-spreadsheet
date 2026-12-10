import { useState } from "react";
import { isAcceptable } from "../domain/batch/batchStore";
import type { BatchDocument } from "../domain/batch/types";
import type { Flag } from "../domain/reconciliation/types";
import { StatusBadge } from "./StatusBadge";
import styles from "./BatchTable.module.css";

function orDash(value: string | null) {
  return value ?? <span className={styles.muted}>—</span>;
}

const LINE_ITEM_FIELD_PATTERN = /^lineItems\[(\d+)\]\.(\w+)$/;

// Turns a raw field path like "lineItems[0].description" or "invoiceNumber" into a
// plain-English label ("Line item 1 description", "Invoice Number") so users never see the
// camelCase field key the domain layer uses.
function humanizeFieldName(field: string): string {
  const lineItemMatch = field.match(LINE_ITEM_FIELD_PATTERN);
  if (lineItemMatch) {
    const [, index, property] = lineItemMatch;
    return `Line item ${Number(index) + 1} ${property}`;
  }
  const spaced = field.replace(/([A-Z])/g, " $1");
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}

function describeFlag(flag: Flag): string {
  const fieldLabel = humanizeFieldName(flag.field);
  if (flag.message.toLowerCase().startsWith(fieldLabel.toLowerCase())) {
    return flag.message;
  }
  return `${fieldLabel}: ${flag.message}`;
}

interface EditableFieldProps {
  value: string | null;
  highlighted: boolean;
  // Accept only resolves a model-uncertain Flag (see isAcceptable) - the button is shown
  // only when that's true, so it's never offered as a dead end for a Flag it can't clear.
  canAccept: boolean;
  onCommit: (value: string) => void;
  onAccept: () => void;
}

// Keyed on `value` by every call site below, so a value change committed elsewhere (Accept,
// Retry, another edit re-reconciling this Field) remounts this component with a fresh draft
// instead of needing an effect to resync local state with the prop.
function EditableField({ value, highlighted, canAccept, onCommit, onAccept }: EditableFieldProps) {
  const [draft, setDraft] = useState(value ?? "");

  return (
    <div className={styles.editableField}>
      <input
        className={`${styles.fieldInput} ${highlighted ? styles.fieldInputFlagged : ""}`}
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={() => {
          if (draft !== (value ?? "")) onCommit(draft);
        }}
      />
      {canAccept && (
        <button type="button" className={styles.acceptButton} onClick={onAccept}>
          Accept
        </button>
      )}
    </div>
  );
}

export interface BatchTableProps {
  batch: BatchDocument[];
  onEditField: (documentId: string, fieldPath: string, value: string) => void;
  onAcceptField: (documentId: string, fieldPath: string) => void;
  onRetry: (documentId: string) => void;
}

export function BatchTable({ batch, onEditField, onAcceptField, onRetry }: BatchTableProps) {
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
            <th className={styles.documentHeader}>Document</th>
            <th>Status</th>
            <th>Vendor</th>
            <th>Invoice Number</th>
            <th>Date</th>
            <th>Currency</th>
            <th>Line Items</th>
            <th>Totals</th>
            <th>Flags</th>
            <th>Actions</th>
          </tr>
        </thead>
        <tbody>
          {batch.map((doc) => {
            const flagsFor = (fieldPath: string) => doc.flags.filter((flag) => flag.field === fieldPath);
            const isFlagged = (fieldPath: string) => flagsFor(fieldPath).length > 0;
            const canAccept = (fieldPath: string) => flagsFor(fieldPath).some(isAcceptable);

            return (
              <tr key={doc.id}>
                <td className={styles.documentName} title={doc.name}>
                  {doc.name}
                </td>
                <td>
                  <StatusBadge status={doc.status} />
                </td>
                <td>
                  {doc.fields ? (
                    <EditableField
                      key={`vendor-${doc.fields.vendor.value}`}
                      value={doc.fields.vendor.value}
                      highlighted={isFlagged("vendor")}
                      canAccept={canAccept("vendor")}
                      onCommit={(value) => onEditField(doc.id, "vendor", value)}
                      onAccept={() => onAcceptField(doc.id, "vendor")}
                    />
                  ) : (
                    orDash(null)
                  )}
                </td>
                <td>
                  {doc.fields ? (
                    <EditableField
                      key={`invoiceNumber-${doc.fields.invoiceNumber?.value}`}
                      value={doc.fields.invoiceNumber?.value ?? null}
                      highlighted={isFlagged("invoiceNumber")}
                      canAccept={canAccept("invoiceNumber")}
                      onCommit={(value) => onEditField(doc.id, "invoiceNumber", value)}
                      onAccept={() => onAcceptField(doc.id, "invoiceNumber")}
                    />
                  ) : (
                    orDash(null)
                  )}
                </td>
                <td>
                  {doc.fields ? (
                    <EditableField
                      key={`date-${doc.fields.date.value}`}
                      value={doc.fields.date.value}
                      highlighted={isFlagged("date")}
                      canAccept={canAccept("date")}
                      onCommit={(value) => onEditField(doc.id, "date", value)}
                      onAccept={() => onAcceptField(doc.id, "date")}
                    />
                  ) : (
                    orDash(null)
                  )}
                </td>
                <td>
                  {doc.fields ? (
                    <EditableField
                      key={`currency-${doc.fields.currency?.value}`}
                      value={doc.fields.currency?.value ?? null}
                      highlighted={isFlagged("currency")}
                      canAccept={canAccept("currency")}
                      onCommit={(value) => onEditField(doc.id, "currency", value)}
                      onAccept={() => onAcceptField(doc.id, "currency")}
                    />
                  ) : (
                    orDash(null)
                  )}
                </td>
                <td>
                  {doc.fields && doc.fields.lineItems.length > 0 ? (
                    <ul className={styles.lineItems}>
                      {doc.fields.lineItems.map((item, index) => {
                        const descriptionPath = `lineItems[${index}].description`;
                        const amountPath = `lineItems[${index}].amount`;
                        return (
                          <li key={index} className={styles.lineItem}>
                            <EditableField
                              key={`description-${item.description.value}`}
                              value={item.description.value}
                              highlighted={isFlagged(descriptionPath)}
                              canAccept={canAccept(descriptionPath)}
                              onCommit={(value) => onEditField(doc.id, descriptionPath, value)}
                              onAccept={() => onAcceptField(doc.id, descriptionPath)}
                            />
                            <EditableField
                              key={`amount-${item.amount.value}`}
                              value={item.amount.value}
                              highlighted={isFlagged(amountPath)}
                              canAccept={canAccept(amountPath)}
                              onCommit={(value) => onEditField(doc.id, amountPath, value)}
                              onAccept={() => onAcceptField(doc.id, amountPath)}
                            />
                          </li>
                        );
                      })}
                    </ul>
                  ) : (
                    <span className={styles.muted}>—</span>
                  )}
                </td>
                <td>
                  {doc.fields ? (
                    <div className={styles.totals}>
                      {(["subtotal", "discount", "shipping", "tax", "total"] as const).map((fieldPath) => (
                        <span key={fieldPath} className={styles.totalsRow}>
                          <span>{humanizeFieldName(fieldPath)}</span>
                          <EditableField
                            key={`${fieldPath}-${doc.fields![fieldPath].value}`}
                            value={doc.fields![fieldPath].value}
                            highlighted={isFlagged(fieldPath)}
                            canAccept={canAccept(fieldPath)}
                            onCommit={(value) => onEditField(doc.id, fieldPath, value)}
                            onAccept={() => onAcceptField(doc.id, fieldPath)}
                          />
                        </span>
                      ))}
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
                <td>
                  {doc.status === "Failed" ? (
                    <button
                      type="button"
                      className={styles.retryButton}
                      onClick={() => onRetry(doc.id)}
                    >
                      Retry
                    </button>
                  ) : (
                    <span className={styles.muted}>—</span>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
