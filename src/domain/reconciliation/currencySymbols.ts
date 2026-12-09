// The one map of recognized currency symbols to their ISO 4217 code, shared by parseMoney
// (which only needs to strip the symbol before parsing an amount) and parseCurrency (which
// needs to resolve it to a code) - so adding or removing a symbol can never update one and
// silently miss the other.
export const CURRENCY_SYMBOL_TO_CODE: Record<string, string> = {
  "$": "USD",
  "£": "GBP",
  "€": "EUR",
  RS: "PKR",
  "RS.": "PKR",
};

function escapeForRegex(symbol: string): string {
  return symbol.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// Matches any recognized symbol, case-insensitively. Longest keys first (e.g. "RS." before
// "RS") so a trailing period is consumed as part of the symbol rather than left dangling.
export const CURRENCY_SYMBOL_PATTERN = new RegExp(
  Object.keys(CURRENCY_SYMBOL_TO_CODE)
    .sort((a, b) => b.length - a.length)
    .map(escapeForRegex)
    .join("|"),
  "gi",
);
