/**
 * Single-currency pricing: the shop sells worldwide in USD. There is one market ("US").
 * No sales tax is added at checkout — the price shown is the price; any import duties are the
 * recipient's responsibility. Shipping is a single flat rate. Quantity price breaks still apply.
 */
export type Market = "US";

export const CURRENCY: Record<Market, "USD"> = { US: "USD" };

/** Quantity price breaks (data, not code). */
const BREAKS = [
  { min: 10, pct: 10 },
  { min: 5, pct: 5 },
];

/** Flat worldwide shipping, in USD minor units (cents). PLACEHOLDER — set a real rate before launch. */
const FLAT_SHIPPING = 599;

/** Accepts a postal/ZIP code from any country: 3–12 characters, letters/digits/space/hyphen. */
export const POSTAL_ANY = /^[A-Za-z0-9][A-Za-z0-9 -]{1,10}[A-Za-z0-9]$/;

export function breakPct(qty: number): number {
  return BREAKS.find((b) => qty >= b.min)?.pct ?? 0;
}

export type QuoteLine = { unitAmount: number; quantity: number };

export type Quote = {
  market: Market;
  currency: "USD";
  lines: { unitAmount: number; quantity: number; gross: number; discount: number; net: number }[];
  subtotal: number;
  discount: number;
  shipping: number;
  tax: number;
  taxLabel: string;
  taxInclusive: boolean;
  /** Always false now: there is no destination-based tax to wait for. */
  taxPending: boolean;
  total: number;
};

/**
 * Works out a cart quote. `region` is accepted for call-site compatibility (addresses still have a
 * region/state field) but no longer affects tax, since there is no checkout tax.
 */
export function quote(_market: Market, lines: QuoteLine[], _region?: string): Quote {
  const priced = lines.map((l) => {
    const gross = l.unitAmount * l.quantity;
    const discount = Math.round((gross * breakPct(l.quantity)) / 100);
    return { ...l, gross, discount, net: gross - discount };
  });
  const subtotal = priced.reduce((n, l) => n + l.gross, 0);
  const discount = priced.reduce((n, l) => n + l.discount, 0);
  const shipping = priced.length ? FLAT_SHIPPING : 0;

  return {
    market: "US",
    currency: "USD",
    lines: priced,
    subtotal,
    discount,
    shipping,
    tax: 0,
    taxLabel: "No tax",
    taxInclusive: false,
    taxPending: false,
    total: subtotal - discount + shipping,
  };
}
