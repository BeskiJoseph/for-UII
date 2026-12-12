export const CURRENCY = { IN: "INR", CA: "CAD" };
/** Quantity price breaks (data, not code). */
const BREAKS = [
    { min: 10, pct: 10 },
    { min: 5, pct: 5 },
];
/** SAMPLE shipping, minor units. Replace with real carrier rates; confirm with the business owner. */
const SHIPPING = { IN: 6000, CA: 499 };
/**
 * SAMPLE Canadian sales tax by province (GST/HST/PST combined). These must be confirmed by an accountant
 * before launch; some provinces exempt certain goods.
 */
export const CA_TAX = {
    AB: { label: "GST", rate: 0.05 },
    BC: { label: "GST + PST", rate: 0.12 },
    MB: { label: "GST + RST", rate: 0.12 },
    NB: { label: "HST", rate: 0.15 },
    NL: { label: "HST", rate: 0.15 },
    NS: { label: "HST", rate: 0.14 },
    NT: { label: "GST", rate: 0.05 },
    NU: { label: "GST", rate: 0.05 },
    ON: { label: "HST", rate: 0.13 },
    PE: { label: "HST", rate: 0.15 },
    QC: { label: "GST + QST", rate: 0.14975 },
    SK: { label: "GST + PST", rate: 0.11 },
    YT: { label: "GST", rate: 0.05 },
};
/** India: prices are tax-inclusive. Sample GST rate on printed cards; confirm with an accountant. */
const IN_GST = 0.18;
export const POSTAL = {
    IN: /^[1-9][0-9]{5}$/,
    CA: /^[ABCEGHJ-NPRSTVXY]\d[ABCEGHJ-NPRSTV-Z][ -]?\d[ABCEGHJ-NPRSTV-Z]\d$/i,
};
export function breakPct(qty) {
    return BREAKS.find((b) => qty >= b.min)?.pct ?? 0;
}
export function quote(market, lines, region) {
    const priced = lines.map((l) => {
        const gross = l.unitAmount * l.quantity;
        const discount = Math.round((gross * breakPct(l.quantity)) / 100);
        return { ...l, gross, discount, net: gross - discount };
    });
    const subtotal = priced.reduce((n, l) => n + l.gross, 0);
    const discount = priced.reduce((n, l) => n + l.discount, 0);
    const shipping = priced.length ? SHIPPING[market] : 0;
    const base = subtotal - discount + shipping;
    if (market === "IN") {
        const tax = Math.round(base - base / (1 + IN_GST));
        return {
            market, currency: "INR", lines: priced, subtotal, discount, shipping,
            tax, taxLabel: "GST (included)", taxInclusive: true, taxPending: false, total: base,
        };
    }
    const t = region ? CA_TAX[region] : undefined;
    const tax = t ? Math.round(base * t.rate) : 0;
    return {
        market, currency: "CAD", lines: priced, subtotal, discount, shipping,
        tax, taxLabel: t?.label ?? "Tax", taxInclusive: false, taxPending: !t, total: base + tax,
    };
}
//# sourceMappingURL=pricing.js.map