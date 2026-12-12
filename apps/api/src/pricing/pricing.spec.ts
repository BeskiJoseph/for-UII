import { describe, expect, it } from "vitest";
import { quote, breakPct } from "./pricing.js";

describe("Pricing (single currency USD, no checkout tax)", () => {
  it("adds flat shipping and no tax", () => {
    const q = quote("US", [{ unitAmount: 900, quantity: 1 }]);
    expect(q.currency).toBe("USD");
    expect(q.subtotal).toBe(900);
    expect(q.shipping).toBe(599);
    expect(q.tax).toBe(0);
    expect(q.taxInclusive).toBe(false);
    expect(q.total).toBe(900 + 599);
  });

  it("applies the 10% quantity break at 10+", () => {
    expect(breakPct(1)).toBe(0);
    expect(breakPct(5)).toBe(5);
    expect(breakPct(10)).toBe(10);
    const q = quote("US", [{ unitAmount: 1000, quantity: 10 }]);
    // gross 10000, 10% discount 1000, + 599 shipping
    expect(q.discount).toBe(1000);
    expect(q.total).toBe(10000 - 1000 + 599);
  });

  it("charges no shipping on an empty cart", () => {
    const q = quote("US", []);
    expect(q.shipping).toBe(0);
    expect(q.total).toBe(0);
  });
});
