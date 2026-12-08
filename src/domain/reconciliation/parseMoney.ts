// Strips currency symbols (£, €, $, Rs) before a value is inspected for its decimal
// separator. Matched case-insensitively so "rs" and "RS" are also recognized.
const CURRENCY_SYMBOL_PATTERN = /Rs\.?|[£€$]/gi;

const MONEY_PATTERN = /^-?\d+(\.\d{1,2})?$/;

// Determines which punctuation mark is the decimal separator so both US/UK-style
// ("1,300.00") and European-style ("1.300,00") money strings parse to the same cents.
// When both '.' and ',' appear, whichever comes last is the decimal separator and the
// other is a thousands separator to strip. When only ',' appears, it's treated as a
// decimal separator solely when exactly two digits follow it (e.g. "1300,50"); a
// three-digit tail (e.g. "1,300") is a thousands separator instead.
function decimalSeparator(value: string): "." | "," | null {
  const lastDot = value.lastIndexOf(".");
  const lastComma = value.lastIndexOf(",");

  if (lastDot !== -1 && lastComma !== -1) {
    return lastComma > lastDot ? "," : ".";
  }

  if (lastComma !== -1) {
    const trailingDigits = value.length - lastComma - 1;
    return trailingDigits === 2 ? "," : null;
  }

  if (lastDot !== -1) {
    return ".";
  }

  return null;
}

export function parseMoney(raw: string): number | null {
  const stripped = raw.trim().replace(CURRENCY_SYMBOL_PATTERN, "").trim();
  if (stripped === "") return null;

  const separator = decimalSeparator(stripped);
  const normalized =
    separator === ","
      ? stripped.replace(/\./g, "").replace(",", ".")
      : stripped.replace(/,/g, "");

  if (!MONEY_PATTERN.test(normalized)) return null;

  const negative = normalized.startsWith("-");
  const unsigned = negative ? normalized.slice(1) : normalized;
  const [whole, fraction = "00"] = unsigned.split(".");
  const cents = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  return negative ? -cents : cents;
}
