import { describe, expect, it } from "vitest";
import { aggregateScores, scoreDocument } from "./score";
import type { EvalGroundTruth, ExtractionOutcomeForScoring } from "./score";

function textField(value: string | null, uncertain?: boolean) {
  return { value, uncertain };
}

function groundTruth(overrides: Partial<EvalGroundTruth> = {}): EvalGroundTruth {
  return {
    fileName: "01-clean.pdf",
    mimeType: "application/pdf",
    defect: "none",
    expectedMismatchFlagReason: null,
    fields: {
      vendor: "Acme Corp",
      invoiceNumber: "INV-1001",
      date: "2026-01-15",
      currency: "USD",
      lineItems: [
        { description: "Widget", amountCents: 1000 },
        { description: "Gadget", amountCents: 550 },
      ],
      subtotalCents: 1550,
      discountCents: 0,
      shippingCents: 200,
      taxCents: 100,
      totalCents: 1850,
    },
    ...overrides,
  };
}

function matchingOutcome(): ExtractionOutcomeForScoring {
  return {
    status: "Ok",
    flags: [],
    fields: {
      vendor: textField("Acme Corp"),
      invoiceNumber: textField("INV-1001"),
      date: textField("2026-01-15"),
      currency: textField("USD"),
      lineItems: [
        { description: textField("Widget"), amount: textField("10.00") },
        { description: textField("Gadget"), amount: textField("5.50") },
      ],
      subtotal: textField("15.50"),
      discount: textField(null),
      shipping: textField("2.00"),
      tax: textField("1.00"),
      total: textField("18.50"),
    },
  };
}

describe("scoreDocument", () => {
  it("matches every field when the extracted outcome agrees with ground truth", () => {
    const result = scoreDocument(groundTruth(), matchingOutcome());

    expect(result.fileName).toBe("01-clean.pdf");
    expect(result.status).toBe("Ok");
    expect(result.fieldMatches).toEqual({
      vendor: true,
      invoiceNumber: true,
      date: true,
      currency: true,
      lineItemsSubtotal: true,
      discount: true,
      shipping: true,
      tax: true,
      total: true,
    });
  });

  it("scores every field false when extraction Failed (fields null)", () => {
    const result = scoreDocument(groundTruth(), { status: "Failed", fields: null, flags: [] });

    expect(result.status).toBe("Failed");
    expect(result.fieldMatches).toEqual({
      vendor: false,
      invoiceNumber: false,
      date: false,
      currency: false,
      lineItemsSubtotal: false,
      discount: false,
      shipping: false,
      tax: false,
      total: false,
    });
  });

  it("detects a wrong_total defect when the model's total_mismatch flag is present", () => {
    const wrongTotal = groundTruth({
      defect: "wrong_total",
      expectedMismatchFlagReason: "total_mismatch",
    });
    const outcome = matchingOutcome();
    outcome.status = "Flagged";
    outcome.flags = [
      { field: "total", reason: "total_mismatch", message: "Total does not match subtotal plus tax." },
    ];

    const result = scoreDocument(wrongTotal, outcome);

    expect(result.mismatchExpected).toBe(true);
    expect(result.mismatchDetected).toBe(true);
  });

  it("misses a wrong_total defect when the expected flag reason is absent", () => {
    const wrongTotal = groundTruth({
      defect: "wrong_total",
      expectedMismatchFlagReason: "total_mismatch",
    });
    const outcome = matchingOutcome();

    const result = scoreDocument(wrongTotal, outcome);

    expect(result.mismatchExpected).toBe(true);
    expect(result.mismatchDetected).toBe(false);
  });

  it("matches currency regardless of whether ground truth or extraction use a symbol or ISO code", () => {
    const symbolGroundTruth = groundTruth({ fields: { ...groundTruth().fields, currency: "$" } });
    const isoOutcome = matchingOutcome();
    isoOutcome.fields!.currency = textField("USD");
    expect(scoreDocument(symbolGroundTruth, isoOutcome).fieldMatches.currency).toBe(true);

    const isoGroundTruth = groundTruth({ fields: { ...groundTruth().fields, currency: "USD" } });
    const symbolOutcome = matchingOutcome();
    symbolOutcome.fields!.currency = textField("$");
    expect(scoreDocument(isoGroundTruth, symbolOutcome).fieldMatches.currency).toBe(true);
  });

  it("matches a discount the model reported as a negative number against a positive ground truth", () => {
    // Mirrors reconcile.ts's own normalization: some invoices print the discount already
    // negated, and the model reports it as printed - reconcile.ts takes Math.abs() before
    // using it, so the scorer must judge this a correct read, not a mismatch.
    const outcome = matchingOutcome();
    outcome.fields!.discount = textField("-2.13");

    const result = scoreDocument(
      groundTruth({ fields: { ...groundTruth().fields, discountCents: 213 } }),
      outcome,
    );

    expect(result.fieldMatches.discount).toBe(true);
  });

  it("sums only the line items that parsed when checking lineItemsSubtotal", () => {
    const outcome = matchingOutcome();
    outcome.fields!.lineItems = [
      { description: textField("Widget"), amount: textField("10.00") },
      { description: textField("Gadget"), amount: textField("not a number") },
    ];

    const result = scoreDocument(groundTruth(), outcome);

    expect(result.fieldMatches.lineItemsSubtotal).toBe(false);
  });
});

describe("aggregateScores", () => {
  it("computes field accuracy, overall accuracy, mismatch detection, and flag rate over a mixed set", () => {
    const perfect = scoreDocument(groundTruth(), matchingOutcome());

    const failed = scoreDocument(groundTruth({ fileName: "02-failed.pdf" }), {
      status: "Failed",
      fields: null,
      flags: [],
    });

    const detectedMismatch = scoreDocument(
      groundTruth({ fileName: "03-wrong-total.pdf", expectedMismatchFlagReason: "total_mismatch" }),
      {
        status: "Flagged",
        fields: matchingOutcome().fields,
        flags: [{ field: "total", reason: "total_mismatch", message: "x" }],
      },
    );

    const report = aggregateScores([perfect, failed, detectedMismatch]);

    expect(report.documentCount).toBe(3);
    expect(report.readableDocumentCount).toBe(2);
    expect(report.fieldAccuracy.vendor).toBe(1);
    expect(report.overallFieldAccuracy).toBeCloseTo((9 + 9) / (2 * 9));
    expect(report.mismatchDetectionRate).toBe(1);
    expect(report.flagRate).toBeCloseTo(2 / 3);
  });

  it("reports a mismatchDetectionRate of 1 when no Document has an injected mismatch", () => {
    const report = aggregateScores([scoreDocument(groundTruth(), matchingOutcome())]);

    expect(report.mismatchDetectionRate).toBe(1);
  });

  it("reports an unreadableCaptureRejectionRate of 1 when no Document has a degraded_capture defect", () => {
    const report = aggregateScores([scoreDocument(groundTruth(), matchingOutcome())]);

    expect(report.unreadableCaptureCount).toBe(0);
    expect(report.unreadableCaptureRejectionRate).toBe(1);
  });

  it("excludes a correctly-rejected degraded_capture Document from the field accuracy denominator", () => {
    const perfect = scoreDocument(groundTruth(), matchingOutcome());

    const rejectedUnreadable = scoreDocument(
      groundTruth({ fileName: "02-degraded.pdf", defect: "degraded_capture" }),
      { status: "Failed", fields: null, flags: [] },
    );

    const report = aggregateScores([perfect, rejectedUnreadable]);

    expect(report.documentCount).toBe(2);
    expect(report.readableDocumentCount).toBe(1);
    expect(report.fieldAccuracy.vendor).toBe(1);
    expect(report.overallFieldAccuracy).toBe(1);
    expect(report.unreadableCaptureCount).toBe(1);
    expect(report.unreadableCaptureRejectedCount).toBe(1);
    expect(report.unreadableCaptureRejectionRate).toBe(1);
  });

  it("includes a degraded_capture Document that resolved to Ok in the field accuracy denominator, but not as a rejection", () => {
    const misreadUnreadable = scoreDocument(
      groundTruth({ fileName: "02-degraded.pdf", defect: "degraded_capture" }),
      matchingOutcome(),
    );

    const report = aggregateScores([misreadUnreadable]);

    expect(report.readableDocumentCount).toBe(1);
    expect(report.fieldAccuracy.vendor).toBe(1);
    expect(report.unreadableCaptureCount).toBe(1);
    expect(report.unreadableCaptureRejectedCount).toBe(0);
    expect(report.unreadableCaptureRejectionRate).toBe(0);
  });

  it("returns zeroed rates for an empty set of scores", () => {
    const report = aggregateScores([]);

    expect(report).toEqual({
      documentCount: 0,
      readableDocumentCount: 0,
      fieldAccuracy: {
        vendor: 0,
        invoiceNumber: 0,
        date: 0,
        currency: 0,
        lineItemsSubtotal: 0,
        discount: 0,
        shipping: 0,
        tax: 0,
        total: 0,
      },
      overallFieldAccuracy: 0,
      mismatchDetectionRate: 1,
      flagRate: 0,
      unreadableCaptureCount: 0,
      unreadableCaptureRejectedCount: 0,
      unreadableCaptureRejectionRate: 1,
    });
  });
});
