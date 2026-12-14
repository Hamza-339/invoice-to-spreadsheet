import { Fragment, useState } from "react";
import { isAcceptable } from "../domain/batch/batchStore";
import type { BatchDocument } from "../domain/batch/types";
import type { Flag } from "../domain/reconciliation/types";
import { StatusBadge } from "./StatusBadge";
import styles from "./BatchTable.module.css";

const COLUMN_COUNT = 9;
const TOTAL_FIELDS = ["subtotal", "discount", "shipping", "tax", "total"] as const;
// Fields edited directly in the compact row - their Accept control (when a flag on them is
// model-uncertain) lives in the expanded panel's Flags list instead, since the compact row has
// no room left for it. Line item and total fields keep their own inline Accept (see
// EditableField), so they're deliberately excluded here to avoid offering Accept twice for the
// same flag.
const TOP_LEVEL_FIELD_PATHS = ["vendor", "invoiceNumber", "date", "currency"];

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

// A row click only toggles expand when the click lands on plain cell content - never when
// it lands on an input, button, or link, so inline editing and the Retry/Accept controls
// keep working without also flipping the expand state out from under the user.
function isInteractiveTarget(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && Boolean(target.closest("input, button, textarea, select, a"));
}

interface EditableFieldProps {
  value: string | null;
  highlighted: boolean;
  // Accept only resolves a model-uncertain Flag (see isAcceptable) - the button is shown
  // only when that's true, so it's never offered as a dead end for a Flag it can't clear.
  canAccept: boolean;
  onCommit: (value: string) => void;
  onAccept: () => void;
  // Set inside the expanded panel, where cells have room to spare - the compact row instead
  // lets the field shrink with its (narrower) column.
  wide?: boolean;
  // Invoice Number must always show in full (never ellipsized) - set only on that field.
  noTruncate?: boolean;
}

// Keyed on `value` by every call site below, so a value change committed elsewhere (Accept,
// Retry, another edit re-reconciling this Field) remounts this component with a fresh draft
// instead of needing an effect to resync local state with the prop.
function EditableField({
  value,
  highlighted,
  canAccept,
  onCommit,
  onAccept,
  wide,
  noTruncate,
}: EditableFieldProps) {
  const [draft, setDraft] = useState(value ?? "");

  return (
    <div className={`${styles.editableField} ${wide ? styles.editableFieldWide : ""}`}>
      <input
        className={`${styles.fieldInput} ${highlighted ? styles.fieldInputFlagged : ""} ${
          noTruncate ? styles.fieldInputNoTruncate : ""
        }`}
        value={draft}
        title={draft || undefined}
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
  const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set());

  if (batch.length === 0) {
    return (
      <div className={styles.wrapper}>
        <p className={styles.empty}>No Documents yet. Add some above to see them processed here.</p>
      </div>
    );
  }

  function toggleExpanded(id: string) {
    setExpandedIds((current) => {
      const next = new Set(current);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }

  return (
    <div className={styles.wrapper}>
      <table className={styles.table}>
        <colgroup>
          <col className={styles.colDocument} />
          <col className={styles.colStatus} />
          <col className={styles.colVendor} />
          <col className={styles.colInvoiceNumber} />
          <col className={styles.colDate} />
          <col className={styles.colCurrency} />
          <col className={styles.colLineItems} />
          <col className={styles.colTotal} />
          <col className={styles.colFlags} />
        </colgroup>
        <thead>
          <tr>
            <th>Document</th>
            <th>Status</th>
            <th>Vendor</th>
            <th>Invoice Number</th>
            <th>Date</th>
            <th>Currency</th>
            <th>Line Items</th>
            <th>Total</th>
            <th>Flags</th>
          </tr>
        </thead>
        <tbody>
          {batch.map((doc) => {
            const flagsFor = (fieldPath: string) => doc.flags.filter((flag) => flag.field === fieldPath);
            const isFlagged = (fieldPath: string) => flagsFor(fieldPath).length > 0;
            const canAccept = (fieldPath: string) => flagsFor(fieldPath).some(isAcceptable);
            // A Failed Document has no Fields to show, but still needs to be expandable so its
            // failure message and Retry button (moved out of the removed Actions column) are reachable.
            const isExpandable = doc.fields !== null || doc.status === "Failed";
            const isExpanded = isExpandable && expandedIds.has(doc.id);
            const lineItemCount = doc.fields?.lineItems.length ?? 0;
            const panelId = `line-items-panel-${doc.id}`;
            // Drives the small icon-only button in the Flags cell: it's the only
            // keyboard-reachable way to reach a Failed row's Retry (that row has no Line Items
            // chip) or a flagged row's Accept controls, without a full Actions column.
            const needsAction = doc.status === "Failed" || doc.flags.some(isAcceptable);

            return (
              <Fragment key={doc.id}>
                <tr
                  className={`${styles.row} ${isExpandable ? styles.rowExpandable : ""}`}
                  onClick={(event) => {
                    if (!isExpandable || isInteractiveTarget(event.target)) return;
                    toggleExpanded(doc.id);
                  }}
                >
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
                        canAccept={false}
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
                        canAccept={false}
                        onCommit={(value) => onEditField(doc.id, "invoiceNumber", value)}
                        onAccept={() => onAcceptField(doc.id, "invoiceNumber")}
                        noTruncate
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
                        canAccept={false}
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
                        canAccept={false}
                        onCommit={(value) => onEditField(doc.id, "currency", value)}
                        onAccept={() => onAcceptField(doc.id, "currency")}
                      />
                    ) : (
                      orDash(null)
                    )}
                  </td>
                  <td>
                    {doc.fields ? (
                      <button
                        type="button"
                        className={styles.lineItemsChip}
                        aria-expanded={isExpanded}
                        aria-controls={panelId}
                        onClick={(event) => {
                          event.stopPropagation();
                          toggleExpanded(doc.id);
                        }}
                      >
                        <span className={styles.chipArrow} aria-hidden="true">
                          ▸
                        </span>
                        {lineItemCount} {lineItemCount === 1 ? "item" : "items"}
                      </button>
                    ) : (
                      <span className={styles.muted}>—</span>
                    )}
                  </td>
                  <td className={styles.totalCell}>
                    {doc.fields ? orDash(doc.fields.total.value) : orDash(null)}
                  </td>
                  <td className={styles.flagsCell}>
                    {doc.flags.length > 0 && (
                      <span
                        className={styles.flagsBadge}
                        title={`${doc.flags.length} ${doc.flags.length === 1 ? "flag" : "flags"}`}
                      >
                        {doc.flags.length}
                      </span>
                    )}
                    {needsAction && (
                      <button
                        type="button"
                        className={styles.flagActionButton}
                        aria-label={
                          doc.status === "Failed"
                            ? "Expand to retry this Document"
                            : "Expand to review flagged Fields"
                        }
                        aria-expanded={isExpanded}
                        aria-controls={panelId}
                        onClick={(event) => {
                          event.stopPropagation();
                          toggleExpanded(doc.id);
                        }}
                      >
                        <span aria-hidden="true">{doc.status === "Failed" ? "↻" : "✓"}</span>
                      </button>
                    )}
                  </td>
                </tr>
                <tr className={styles.expandRow} aria-hidden={!isExpanded}>
                  <td colSpan={COLUMN_COUNT} className={styles.expandCell}>
                    <div
                      id={panelId}
                      className={`${styles.expandWrapper} ${isExpanded ? styles.expandOpen : ""}`}
                    >
                      <div className={styles.expandInner} inert={!isExpanded}>
                        {doc.fields && (
                          <>
                            <div className={styles.expandSection}>
                              <h3 className={styles.expandHeading}>Line items</h3>
                              {doc.fields.lineItems.length > 0 ? (
                                <table className={styles.lineItemsTable}>
                                  <thead>
                                    <tr>
                                      <th>Description</th>
                                      <th>Amount</th>
                                    </tr>
                                  </thead>
                                  <tbody>
                                    {doc.fields.lineItems.map((item, index) => {
                                      const descriptionPath = `lineItems[${index}].description`;
                                      const amountPath = `lineItems[${index}].amount`;
                                      return (
                                        <tr key={index}>
                                          <td>
                                            <EditableField
                                              key={`description-${item.description.value}`}
                                              value={item.description.value}
                                              highlighted={isFlagged(descriptionPath)}
                                              canAccept={canAccept(descriptionPath)}
                                              onCommit={(value) =>
                                                onEditField(doc.id, descriptionPath, value)
                                              }
                                              onAccept={() => onAcceptField(doc.id, descriptionPath)}
                                              wide
                                            />
                                          </td>
                                          <td>
                                            <EditableField
                                              key={`amount-${item.amount.value}`}
                                              value={item.amount.value}
                                              highlighted={isFlagged(amountPath)}
                                              canAccept={canAccept(amountPath)}
                                              onCommit={(value) => onEditField(doc.id, amountPath, value)}
                                              onAccept={() => onAcceptField(doc.id, amountPath)}
                                              wide
                                            />
                                          </td>
                                        </tr>
                                      );
                                    })}
                                  </tbody>
                                </table>
                              ) : (
                                <p className={styles.muted}>No line items recorded.</p>
                              )}
                            </div>

                            <div className={styles.expandSection}>
                              <h3 className={styles.expandHeading}>Totals</h3>
                              <div className={styles.totals}>
                                {TOTAL_FIELDS.map((fieldPath) => (
                                  <span key={fieldPath} className={styles.totalsRow}>
                                    <span>{humanizeFieldName(fieldPath)}</span>
                                    <EditableField
                                      key={`${fieldPath}-${doc.fields![fieldPath].value}`}
                                      value={doc.fields![fieldPath].value}
                                      highlighted={isFlagged(fieldPath)}
                                      canAccept={canAccept(fieldPath)}
                                      onCommit={(value) => onEditField(doc.id, fieldPath, value)}
                                      onAccept={() => onAcceptField(doc.id, fieldPath)}
                                      wide
                                    />
                                  </span>
                                ))}
                              </div>
                            </div>
                          </>
                        )}

                        {doc.status === "Failed" && (
                          <div className={styles.expandSection}>
                            <h3 className={styles.expandHeading}>Failed</h3>
                            {doc.error && <p className={styles.errorMessage}>{doc.error}</p>}
                            <button
                              type="button"
                              className={styles.retryButton}
                              onClick={() => onRetry(doc.id)}
                            >
                              Retry
                            </button>
                          </div>
                        )}

                        {doc.flags.length > 0 && (
                          <div className={styles.expandSection}>
                            <h3 className={styles.expandHeading}>Flags</h3>
                            <ul className={styles.flags}>
                              {doc.flags.map((flag, index) => (
                                <li key={index} className={styles.flag}>
                                  <span>{describeFlag(flag)}</span>
                                  {isAcceptable(flag) && TOP_LEVEL_FIELD_PATHS.includes(flag.field) && (
                                    <button
                                      type="button"
                                      className={styles.acceptButton}
                                      onClick={() => onAcceptField(doc.id, flag.field)}
                                    >
                                      Accept
                                    </button>
                                  )}
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}
                      </div>
                    </div>
                  </td>
                </tr>
              </Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
