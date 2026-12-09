import { CURRENCY_SYMBOL_TO_CODE } from "./currencySymbols";

// Normalizes a Currency Field to its 3-letter ISO 4217 code - either because it's already
// one (case-insensitive), or because it's one of the symbols parseMoney already strips when
// reading a money amount (see currencySymbols.ts, shared by both so they can't drift apart).
const ISO_CODE_PATTERN = /^[A-Za-z]{3}$/;

export function parseCurrency(raw: string): string | null {
  const trimmed = raw.trim();
  if (trimmed === "") return null;

  if (ISO_CODE_PATTERN.test(trimmed)) {
    return trimmed.toUpperCase();
  }

  return CURRENCY_SYMBOL_TO_CODE[trimmed.toUpperCase()] ?? null;
}
