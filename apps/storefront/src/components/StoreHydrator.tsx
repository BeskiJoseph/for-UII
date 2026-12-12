"use client";

/**
 * The store used to persist a chosen market and guess one on first load. The shop is now single-currency
 * (USD) with no per-visitor market, so there is nothing to rehydrate or guess. Kept as a no-op so its
 * import in the root layout stays valid; safe to remove later.
 */
export function StoreHydrator() {
  return null;
}
