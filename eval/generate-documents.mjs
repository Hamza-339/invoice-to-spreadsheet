// Regenerates the labelled Eval document set under eval/documents/ - the 30-50 invoice/receipt
// Documents the Eval harness (eval/runEval.ts) runs the real pipeline against, plus the
// eval/documents/ground-truth.json it's scored against. Re-run with
// `node eval/generate-documents.mjs` if the document set needs to change.
//
// Kept entirely separate from scripts/generate-sample-invoices.mjs (public/sample-invoices/,
// used by the "Try with sample invoices" button): that set is a handful of invoices chosen
// for visual variety in a demo; this one is 30-50 invoices with known ground truth, a quarter
// of them carrying a deliberately injected defect, so the Eval measures mismatch detection and
// flag rate rather than just clean-invoice field accuracy. None of this data is real - every
// vendor, amount, and invoice number here is made up for Eval purposes.
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { deflateSync } from "node:zlib";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

// A tiny CRC32 implementation (the PNG chunk checksum) - avoids pulling in an image library
// just to produce one deliberately-illegible document; every other document stays a pdf-lib PDF.
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c;
  }
  return table;
})();

function crc32(buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) {
    crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const typeBuffer = Buffer.from(type, "ascii");
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuffer, data])), 0);
  return Buffer.concat([length, typeBuffer, data, crc]);
}

// Encodes an 8-bit grayscale PNG from a flat width*height pixel buffer - just enough of the
// PNG spec (IHDR/IDAT/IEND, no filtering per scanline) to produce a file every PNG decoder,
// including Claude's vision input, reads correctly.
function encodeGrayscalePng(width, height, pixels) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 0; // color type: grayscale
  ihdr[10] = 0; // compression
  ihdr[11] = 0; // filter
  ihdr[12] = 0; // interlace

  const raw = Buffer.alloc((width + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (width + 1)] = 0; // filter type: none, required before each scanline
    pixels.copy(raw, y * (width + 1) + 1, y * width, (y + 1) * width);
  }
  const idat = deflateSync(raw);

  return Buffer.concat([
    PNG_SIGNATURE,
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", idat),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

// Renders a deliberately illegible "blurry photo" capture as a true raster image with no
// embedded text layer at all - unlike a PDF (even one with visual noise drawn over real text),
// where Claude's Document reading can fall back to the underlying extractable text and read
// straight through any vector overlay. Low-resolution blocky noise, blurred by upsampling from
// a coarse grid, simulates a bad phone photo: out of focus, poorly lit, no legible structure.
function renderDegradedCapturePng(seedIndex) {
  const width = 400;
  const height = 520;
  const blockSize = 10;
  let seed = seedIndex * 7919 + 13;
  function nextRandom() {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    return seed / 0x7fffffff;
  }

  const blockCols = Math.ceil(width / blockSize);
  const blockRows = Math.ceil(height / blockSize);
  const blockValues = new Array(blockCols * blockRows);
  for (let i = 0; i < blockValues.length; i++) {
    // Biased toward light gray (paper) with occasional darker smudges (ink/shadow), rather
    // than uniform noise - closer to what an out-of-focus document photo actually looks like.
    blockValues[i] = nextRandom() > 0.75 ? 60 + nextRandom() * 60 : 180 + nextRandom() * 50;
  }

  const pixels = Buffer.alloc(width * height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const blockX = Math.floor(x / blockSize);
      const blockY = Math.floor(y / blockSize);
      pixels[y * width + x] = Math.round(blockValues[blockY * blockCols + blockX]);
    }
  }

  return encodeGrayscalePng(width, height, pixels);
}

const outDir = path.join(path.dirname(fileURLToPath(import.meta.url)), "documents");

const VENDORS = [
  "Northwind Office Supplies",
  "Blue Harbor Cafe",
  "Lighthouse Consulting LLC",
  "Fernwood Landscaping",
  "Cobalt Print & Copy",
  "Driftwood Hardware",
  "Sunrise Bakery Co.",
  "Juniper Legal Services",
  "Harborline Freight",
  "Maple & Co. Design Studio",
  "Red Kite Courier",
  "Thistle Grove Nursery",
  "Anchor Point IT Services",
  "Willowbrook Catering",
  "Granite Peak Construction Supply",
  "Cedar Lane Bookshop",
  "Amber Fields Farm Market",
  "Stonegate Auto Repair",
];

const LINE_ITEM_POOL = [
  { description: "A4 copy paper, 5 reams", amountCents: 4250 },
  { description: "Toner cartridge, black", amountCents: 8900 },
  { description: "Desk organizer set", amountCents: 2150 },
  { description: "Catering platter, assorted sandwiches", amountCents: 6500 },
  { description: "Coffee urn, 50-cup", amountCents: 3200 },
  { description: "Website accessibility audit, 12 hours", amountCents: 180000 },
  { description: "Lawn mowing, monthly plan", amountCents: 12000 },
  { description: "Mulch delivery, 10 cubic yards", amountCents: 34500 },
  { description: "Business card printing, 500 count", amountCents: 3800 },
  { description: "Banner printing, 4x8 ft", amountCents: 7200 },
  { description: "Cordless drill kit", amountCents: 15900 },
  { description: "Box of wood screws, assorted", amountCents: 1450 },
  { description: "Sourdough loaf, 20 count", amountCents: 9000 },
  { description: "Birthday cake, 2-tier", amountCents: 6800 },
  { description: "Contract review, 3 hours", amountCents: 45000 },
  { description: "Trademark filing assistance", amountCents: 32000 },
  { description: "Freight, 2 pallets, regional", amountCents: 28900 },
  { description: "Fuel surcharge", amountCents: 1900 },
  { description: "Logo design package", amountCents: 65000 },
  { description: "Business card design", amountCents: 12000 },
  { description: "Same-day courier, downtown", amountCents: 2400 },
  { description: "Package insurance", amountCents: 800 },
  { description: "Potted maple sapling", amountCents: 5400 },
  { description: "Garden soil, 3 bags", amountCents: 2700 },
  { description: "Firewall configuration review", amountCents: 52000 },
  { description: "Managed backup, monthly", amountCents: 9900 },
  { description: "Wedding catering, 80 guests", amountCents: 240000 },
  { description: "Linen rental", amountCents: 18000 },
  { description: "Concrete mix, 20 bags", amountCents: 16000 },
  { description: "Rebar, 10 ft lengths (x12)", amountCents: 9600 },
  { description: "Used hardcover novel", amountCents: 1200 },
  { description: "Reading lamp", amountCents: 3400 },
  { description: "Farm box, seasonal produce", amountCents: 4100 },
  { description: "Honey jar, 16 oz", amountCents: 1100 },
  { description: "Brake pad replacement, front", amountCents: 14500 },
  { description: "Oil change, synthetic", amountCents: 7900 },
];

const CURRENCIES = ["$", "USD", "EUR", "£", "GBP", "€"];

function formatMoney(cents, symbolOrCode) {
  const negative = cents < 0;
  const absolute = Math.abs(cents);
  const formatted = `${Math.floor(absolute / 100)}.${String(absolute % 100).padStart(2, "0")}`;
  const sign = negative ? "-" : "";
  // ISO codes are printed with a trailing space ("42.00 USD"); symbols are printed directly
  // against the amount ("$42.00") - both forms appear on real invoices.
  return /^[A-Z]{3}$/.test(symbolOrCode)
    ? `${sign}${formatted} ${symbolOrCode}`
    : `${sign}${symbolOrCode}${formatted}`;
}

function buildLineItems(index, count) {
  const items = [];
  for (let i = 0; i < count; i++) {
    items.push(LINE_ITEM_POOL[(index * 2 + i) % LINE_ITEM_POOL.length]);
  }
  return items;
}

function buildDocumentDefinition(index) {
  const vendor = VENDORS[index % VENDORS.length];
  const currency = CURRENCIES[index % CURRENCIES.length];
  const lineItemCount = 1 + (index % 3);
  const lineItems = buildLineItems(index, lineItemCount);
  const subtotalCents = lineItems.reduce((sum, item) => sum + item.amountCents, 0);
  const discountCents = index % 5 === 0 ? Math.round(subtotalCents * 0.05) : 0;
  const shippingCents = index % 4 === 0 ? 695 : 0;
  const taxCents = index % 2 === 0 ? Math.round(subtotalCents * 0.08) : 0;

  const month = String(1 + (index % 12)).padStart(2, "0");
  const day = String(1 + (index % 27)).padStart(2, "0");

  return {
    index,
    vendor,
    invoiceNumber: `INV-${2000 + index}`,
    date: `2026-${month}-${day}`,
    currency,
    lineItems,
    subtotalCents,
    discountCents,
    shippingCents,
    taxCents,
  };
}

// Assigns a defect to each document index. The first 24 documents are clean (every field reads
// cleanly and the arithmetic reconciles); the last 12 carry one deliberate, labelled defect
// each, split evenly across the four kinds called out in issue #12 - so mismatch detection and
// flag rate are measured against a known set of broken invoices, not just inferred from clean
// ones.
function defectFor(index) {
  if (index < 24) return "none";
  if (index < 27) return "wrong_total";
  if (index < 30) return "lineitems_dont_add_up";
  if (index < 33) return "missing_tax";
  return "degraded_capture";
}

// Applies a defect on top of an otherwise-clean document definition, returning the printed
// (possibly wrong) subtotal/total alongside the Eval ground truth: what a correct reading of
// the Document as printed - defect included - actually is, and which Reconciliation Check
// mismatch (if any) that printed defect should trigger.
function applyDefect(document) {
  const { subtotalCents, discountCents, shippingCents, taxCents } = document;
  const correctTotalCents = subtotalCents - discountCents + shippingCents + taxCents;

  switch (document.defect) {
    case "wrong_total": {
      // Subtotal and tax/shipping/discount are all printed correctly and consistently with
      // each other - only the printed total itself is wrong, by well over the 1-cent
      // tolerance, so only a total_mismatch fires (not a subtotal_mismatch too).
      const printedTotalCents = correctTotalCents + 1500;
      return {
        ...document,
        printedSubtotalCents: subtotalCents,
        printedTotalCents,
        expectedMismatchFlagReason: "total_mismatch",
      };
    }
    case "lineitems_dont_add_up": {
      // The printed subtotal doesn't match what the line items actually add up to, but the
      // printed total is internally consistent with that (wrong) printed subtotal - per ADR
      // 0003, the total check reconciles against the printed subtotal, never the line items
      // sum, so this should flag the subtotal only.
      const printedSubtotalCents = subtotalCents + 2000;
      const printedTotalCents = printedSubtotalCents - discountCents + shippingCents + taxCents;
      return {
        ...document,
        printedSubtotalCents,
        printedTotalCents,
        expectedMismatchFlagReason: "subtotal_mismatch",
      };
    }
    case "missing_tax": {
      // Tax is printed as its own line (so the Document is never mistaken for one with no
      // tax), but the vendor's printed total forgot to add it in - a believable real-world
      // invoicing error, and still a total_mismatch once reconciled against the printed
      // subtotal plus the printed (but uncounted) tax line.
      const effectiveTaxCents = taxCents === 0 ? Math.round(subtotalCents * 0.08) : taxCents;
      const printedTotalCents = subtotalCents - discountCents + shippingCents;
      return {
        ...document,
        taxCents: effectiveTaxCents,
        printedSubtotalCents: subtotalCents,
        printedTotalCents,
        expectedMismatchFlagReason: "total_mismatch",
      };
    }
    case "degraded_capture":
      // Arithmetically clean - the defect is that the Document itself is unreadable, not that
      // its numbers are wrong. No Reconciliation Check mismatch is expected here; this
      // Document's job is to exercise flag rate (does the pipeline correctly resolve an
      // unreadable capture to Flagged/Failed, per GLOSSARY.md's "Failed" entry) rather than
      // mismatch detection. Ground truth still carries the true values the Document would
      // have shown if captured cleanly - scoring near-0% field accuracy against an image that
      // carries no recoverable signal is the CORRECT Eval outcome for this Document, not a
      // flaw in the ground truth.
      return {
        ...document,
        printedSubtotalCents: subtotalCents,
        printedTotalCents: correctTotalCents,
        expectedMismatchFlagReason: null,
      };
    default:
      return {
        ...document,
        printedSubtotalCents: subtotalCents,
        printedTotalCents: correctTotalCents,
        expectedMismatchFlagReason: null,
      };
  }
}

function fileNameFor(document) {
  const slug = document.vendor
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
  const suffix = document.defect === "none" ? "" : `-${document.defect.replace(/_/g, "-")}`;
  const extension = document.defect === "degraded_capture" ? "png" : "pdf";
  return `${String(document.index).padStart(2, "0")}-${slug}${suffix}.${extension}`;
}

// pdf-lib stamps the current wall-clock time into a new PDF's CreationDate/ModDate by
// default, so regenerating this set with no real content change would still produce a
// binary diff across every PDF. Fixing both to a constant keeps reruns of this script
// diff-silent unless an invoice's actual data changed.
const FIXED_PDF_DATE = new Date("2026-01-01T00:00:00Z");

async function renderInvoicePdf(document) {
  const pdf = await PDFDocument.create();
  pdf.setCreationDate(FIXED_PDF_DATE);
  pdf.setModificationDate(FIXED_PDF_DATE);
  const page = pdf.addPage([612, 792]);
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);

  let y = 740;
  const left = 56;
  const amountColumn = 500;

  function line(text, { x = left, size = 11, useFont = font, color = rgb(0, 0, 0) } = {}) {
    page.drawText(text, { x, y, size, font: useFont, color });
    y -= size + 8;
  }

  line(document.vendor, { size: 20, useFont: bold });
  y -= 6;
  line(`Invoice #${document.invoiceNumber}`);
  line(`Date: ${document.date}`);
  line(`Currency: ${document.currency}`);
  y -= 16;

  line("Description", { useFont: bold });
  page.drawText("Amount", { x: amountColumn, y: y + 19, size: 11, font: bold });
  y -= 8;

  for (const item of document.lineItems) {
    page.drawText(item.description, { x: left, y, size: 11, font });
    page.drawText(formatMoney(item.amountCents, document.currency), { x: amountColumn, y, size: 11, font });
    y -= 19;
  }

  y -= 10;
  function totalsLine(label, cents, { useFont = font } = {}) {
    page.drawText(label, { x: 380, y, size: 11, font: useFont });
    page.drawText(formatMoney(cents, document.currency), { x: amountColumn, y, size: 11, font: useFont });
    y -= 19;
  }

  totalsLine("Subtotal", document.printedSubtotalCents);
  if (document.discountCents) totalsLine("Discount", -document.discountCents);
  if (document.shippingCents) totalsLine("Shipping", document.shippingCents);
  if (document.taxCents) totalsLine("Tax", document.taxCents);
  totalsLine("Total", document.printedTotalCents, { useFont: bold });

  return pdf.save();
}

async function renderDocumentFile(document) {
  if (document.defect === "degraded_capture") {
    return renderDegradedCapturePng(document.index);
  }
  return renderInvoicePdf(document);
}

function toGroundTruth(document, fileName) {
  return {
    fileName,
    mimeType: document.defect === "degraded_capture" ? "image/png" : "application/pdf",
    defect: document.defect,
    expectedMismatchFlagReason: document.expectedMismatchFlagReason,
    fields: {
      vendor: document.vendor,
      invoiceNumber: document.invoiceNumber,
      date: document.date,
      currency: document.currency,
      lineItems: document.lineItems.map((item) => ({
        description: item.description,
        amountCents: item.amountCents,
      })),
      subtotalCents: document.printedSubtotalCents,
      discountCents: document.discountCents,
      shippingCents: document.shippingCents,
      taxCents: document.taxCents,
      totalCents: document.printedTotalCents,
    },
  };
}

const DOCUMENT_COUNT = 36;

async function main() {
  await mkdir(outDir, { recursive: true });

  const groundTruths = [];
  for (let index = 0; index < DOCUMENT_COUNT; index++) {
    const document = applyDefect({ ...buildDocumentDefinition(index), defect: defectFor(index) });
    const fileName = fileNameFor(document);
    const bytes = await renderDocumentFile(document);
    await writeFile(path.join(outDir, fileName), bytes);
    groundTruths.push(toGroundTruth(document, fileName));
  }

  await writeFile(
    path.join(outDir, "ground-truth.json"),
    JSON.stringify(groundTruths, null, 2) + "\n",
  );

  console.log(`Wrote ${DOCUMENT_COUNT} Eval documents and ground-truth.json to ${outDir}`);
}

main();
