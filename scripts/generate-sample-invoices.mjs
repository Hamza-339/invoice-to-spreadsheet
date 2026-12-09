// Regenerates the synthetic PDFs under public/sample-invoices/ used by the
// "Try with sample invoices" button. Re-run with `node scripts/generate-sample-invoices.mjs`
// if the sample set needs to change. None of this data is real - every vendor, amount, and
// invoice number here is made up for demo purposes.
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";

const outDir = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "public", "sample-invoices");

function formatMoney(cents) {
  const negative = cents < 0;
  const absolute = Math.abs(cents);
  const formatted = `${Math.floor(absolute / 100)}.${String(absolute % 100).padStart(2, "0")}`;
  return `${negative ? "-" : ""}$${formatted}`;
}

async function renderInvoice({ fileName, vendor, invoiceNumber, date, lineItems, discountCents, shippingCents, taxCents }) {
  const pdf = await PDFDocument.create();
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

  line(vendor, { size: 20, useFont: bold });
  y -= 6;
  line(`Invoice #${invoiceNumber}`);
  line(`Date: ${date}`);
  line(`Currency: USD`);
  y -= 16;

  line("Description", { useFont: bold });
  page.drawText("Amount", { x: amountColumn, y: y + 19, size: 11, font: bold });
  y -= 8;

  const subtotalCents = lineItems.reduce((sum, item) => sum + item.amountCents, 0);
  for (const item of lineItems) {
    page.drawText(item.description, { x: left, y, size: 11, font });
    page.drawText(formatMoney(item.amountCents), { x: amountColumn, y, size: 11, font });
    y -= 19;
  }

  y -= 10;
  function totalsLine(label, cents, { useFont = font } = {}) {
    page.drawText(label, { x: 380, y, size: 11, font: useFont });
    page.drawText(formatMoney(cents), { x: amountColumn, y, size: 11, font: useFont });
    y -= 19;
  }

  totalsLine("Subtotal", subtotalCents);
  if (discountCents) totalsLine("Discount", -discountCents);
  if (shippingCents) totalsLine("Shipping", shippingCents);
  if (taxCents) totalsLine("Tax", taxCents);

  const totalCents = subtotalCents - discountCents + shippingCents + taxCents;
  totalsLine("Total", totalCents, { useFont: bold });

  const bytes = await pdf.save();
  await writeFile(path.join(outDir, fileName), bytes);
}

async function main() {
  await mkdir(outDir, { recursive: true });

  await renderInvoice({
    fileName: "01-northwind-office-supplies.pdf",
    vendor: "Northwind Office Supplies",
    invoiceNumber: "NW-10432",
    date: "2026-01-14",
    lineItems: [
      { description: "A4 copy paper, 5 reams", amountCents: 4250 },
      { description: "Toner cartridge, black", amountCents: 8900 },
      { description: "Desk organizer set", amountCents: 2150 },
    ],
    discountCents: 0,
    shippingCents: 695,
    taxCents: 1280,
  });

  await renderInvoice({
    fileName: "02-blue-harbor-cafe-receipt.pdf",
    vendor: "Blue Harbor Cafe",
    invoiceNumber: "BH-2208",
    date: "2026-02-03",
    lineItems: [
      { description: "Catering platter, assorted sandwiches", amountCents: 6500 },
      { description: "Coffee urn, 50-cup", amountCents: 3200 },
    ],
    discountCents: 500,
    shippingCents: 0,
    taxCents: 783,
  });

  await renderInvoice({
    fileName: "03-lighthouse-consulting.pdf",
    vendor: "Lighthouse Consulting LLC",
    invoiceNumber: "LC-00917",
    date: "2026-02-20",
    lineItems: [{ description: "Website accessibility audit, 12 hours", amountCents: 180000 }],
    discountCents: 0,
    shippingCents: 0,
    taxCents: 0,
  });

  console.log(`Wrote 3 sample invoices to ${outDir}`);
}

main();
