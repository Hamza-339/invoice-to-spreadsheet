// Builds an exact decimal string from integer minor units using only integer arithmetic
// (never a float division + toFixed), so an exported money value can never pick up
// floating-point rounding error.
export function formatCents(cents: number): string {
  const negative = cents < 0;
  const absolute = Math.abs(cents);
  const whole = Math.trunc(absolute / 100);
  const fraction = String(absolute % 100).padStart(2, "0");
  return `${negative ? "-" : ""}${whole}.${fraction}`;
}
