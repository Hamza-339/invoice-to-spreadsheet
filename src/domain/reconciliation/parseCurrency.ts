// Normalizes a Currency Field to its 3-letter ISO 4217 code - either because it's already
// one (case-insensitive), or because it's one of the symbols parseMoney already strips when
// reading a money amount. The symbol list mirrors parseMoney's CURRENCY_SYMBOL_PATTERN, kept
// separate because parseMoney only needs to discard the symbol, never resolve it to a code.
const SYMBOL_TO_CODE: Record<string, string> = {
  "$": "USD",
  "£": "GBP",
  "€": "EUR",
  RS: "PKR",
  "RS.": "PKR",
};

const ISO_CODE_PATTERN = /^[A-Za-z]{3}$/;

export function parseCurrency(raw: string): string | null {
  const trimmed = raw.trim();
  if (trimmed === "") return null;

  if (ISO_CODE_PATTERN.test(trimmed)) {
    return trimmed.toUpperCase();
  }

  return SYMBOL_TO_CODE[trimmed.toUpperCase()] ?? null;
}
