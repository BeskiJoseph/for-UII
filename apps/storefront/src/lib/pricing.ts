/** Quantity price breaks. Mirrors the API (which is the source of truth when you check out). */
export function breakPct(qty: number): number {
  if (qty >= 10) return 10;
  if (qty >= 5) return 5;
  return 0;
}
