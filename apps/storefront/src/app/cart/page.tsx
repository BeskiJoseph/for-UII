"use client";

import { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { Breadcrumbs } from "@/components/catalogue/Breadcrumbs";
import { useLocalCart, type CartItem } from "@/lib/demo-store";

export default function CartPage() {
  const { items, isLoaded, updateQty, removeItem, clearCart, subtotal, totalCount } = useLocalCart();

  const [promoCode, setPromoCode] = useState("");
  const [appliedPromo, setAppliedPromo] = useState<{ code: string; percent: number } | null>({
    code: "WELCOME10",
    percent: 10,
  });
  const [promoError, setPromoError] = useState("");
  const [shippingMethod, setShippingMethod] = useState<"standard" | "priority" | "express">("standard");

  const shippingCost = subtotal > 35 ? 0 : shippingMethod === "standard" ? 3.50 : shippingMethod === "priority" ? 5.99 : 12.99;
  const discountAmount = appliedPromo ? (subtotal * appliedPromo.percent) / 100 : 0;
  const taxAmount = (subtotal - discountAmount) * 0.08;
  const finalTotal = Math.max(0, subtotal - discountAmount + shippingCost + taxAmount);

  const handleApplyPromo = (e: React.FormEvent) => {
    e.preventDefault();
    setPromoError("");
    const code = promoCode.trim().toUpperCase();
    if (!code) return;

    if (code === "WELCOME10" || code === "MAGIC10") {
      setAppliedPromo({ code, percent: 10 });
      setPromoCode("");
    } else if (code === "MAGIC20") {
      setAppliedPromo({ code, percent: 20 });
      setPromoCode("");
    } else {
      setPromoError("Invalid promo code. Try 'WELCOME10' for 10% off.");
    }
  };

  return (
    <div className="min-h-screen bg-[#fbf5ee] text-[#1e232e]">
      <div className="mx-auto max-w-[1240px] px-4 py-8 sm:px-6 lg:px-8">
        <Breadcrumbs items={[{ label: "Shopping Cart" }]} />

        <div className="mt-6 border-b border-[#ece2d8] pb-5">
          <h1 className="font-heading text-3xl sm:text-4xl font-bold tracking-tight text-[#1a1f2c]">
            Shopping Cart
          </h1>
          <p className="mt-1 text-sm sm:text-base text-[#656c7b]">
            Review your personalized cards, curated gifts, and scheduled deliveries.
          </p>
        </div>

        {!isLoaded ? (
          <div className="py-20 text-center text-sm text-[#7e8594]">Loading your cart...</div>
        ) : items.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 px-4 text-center">
            <div className="flex h-16 w-16 items-center justify-center rounded-full bg-[#f4e8dc] text-[#b55233] mb-4">
              <svg className="h-8 w-8" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.8">
                <path strokeLinecap="round" strokeLinejoin="round" d="M16 11V7a4 4 0 00-8 0v4M5 9h14l1 12H4L5 9z" />
              </svg>
            </div>
            <h2 className="font-heading text-2xl font-bold text-[#1e232e]">Your cart is currently empty</h2>
            <p className="mt-1.5 max-w-md text-sm text-[#676e7d]">
              Ready to send something personal? Pick a finished design or make your own from a blank canvas.
            </p>
            <div className="mt-6 flex flex-wrap gap-3 justify-center">
              <Link
                href="/cards"
                className="rounded-full bg-[#b55233] px-6 py-2.5 text-xs sm:text-sm font-bold text-white shadow-xs transition-transform hover:scale-105 active:scale-95"
              >
                Browse Cards
              </Link>
              <Link
                href="/gifts"
                className="rounded-full border border-[#2b303d] px-6 py-2.5 text-xs sm:text-sm font-bold text-[#2b303d] hover:bg-black/5 transition-colors"
              >
                Browse Gifts
              </Link>
            </div>
          </div>
        ) : (
          <div className="mt-8 grid gap-10 lg:grid-cols-[1fr_380px] lg:gap-12">
            {/* Items list */}
            <div>
              <div className="flex items-center justify-between pb-3 border-b border-[#ece2d8] text-xs font-bold uppercase tracking-wider text-[#79808f]">
                <span>Items ({totalCount})</span>
                <button
                  type="button"
                  onClick={clearCart}
                  className="text-xs font-semibold text-[#b55233] hover:underline normal-case tracking-normal"
                >
                  Clear Cart
                </button>
              </div>

              <div className="divide-y divide-[#ece2d8]">
                {items.map((item) => (
                  <div key={item.id} className="py-5 flex gap-4 sm:gap-6 items-start">
                    {/* Thumbnail */}
                    <Link
                      href={`/product/${item.productSlug}`}
                      className="relative h-24 w-20 sm:h-28 sm:w-24 shrink-0 overflow-hidden rounded-md border border-[#e0d6c8] bg-white shadow-2xs"
                    >
                      <Image
                        src={item.image}
                        alt={item.title}
                        fill
                        className="object-cover object-center"
                      />
                    </Link>

                    {/* Details */}
                    <div className="flex-1 min-w-0 flex flex-col justify-between h-full">
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <Link
                            href={`/product/${item.productSlug}`}
                            className="font-heading text-base sm:text-lg font-bold text-[#1e232e] hover:text-[#b55233] transition-colors"
                          >
                            {item.title}
                          </Link>
                          <span className="text-base sm:text-lg font-bold text-[#1e232e]">
                            ${(item.price * item.quantity).toFixed(2)}
                          </span>
                        </div>

                        <div className="mt-1 flex flex-wrap gap-2 text-xs text-[#6e7584]">
                          {item.format && (
                            <span className="rounded-md bg-[#f3eae0] px-2 py-0.5 font-medium text-[#444a56]">
                              {item.format}
                            </span>
                          )}
                          {item.paper && (
                            <span className="rounded-md bg-[#f3eae0] px-2 py-0.5 font-medium text-[#444a56]">
                              {item.paper}
                            </span>
                          )}
                          <span className="text-[#888f9e]">
                            (${item.price.toFixed(2)} each)
                          </span>
                        </div>
                      </div>

                      {/* Quantity & Remove controls */}
                      <div className="mt-4 flex items-center justify-between">
                        <div className="flex items-center rounded-full border border-[#d8ccbe] bg-[#fffaf5]">
                          <button
                            type="button"
                            onClick={() => updateQty(item.id, item.quantity - 1)}
                            className="px-3 py-1 text-sm font-bold text-[#565d6c] hover:text-[#1e232e]"
                            aria-label="Decrease quantity"
                          >
                            −
                          </button>
                          <span className="w-8 text-center text-xs sm:text-sm font-bold text-[#1e232e]">
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() => updateQty(item.id, item.quantity + 1)}
                            className="px-3 py-1 text-sm font-bold text-[#565d6c] hover:text-[#1e232e]"
                            aria-label="Increase quantity"
                          >
                            +
                          </button>
                        </div>

                        <button
                          type="button"
                          onClick={() => removeItem(item.id)}
                          className="text-xs font-semibold text-[#8b919e] hover:text-[#b53333] transition-colors"
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {/* Continue shopping banner */}
              <div className="mt-8 pt-4 border-t border-[#ece2d8]">
                <Link
                  href="/cards"
                  className="inline-flex items-center gap-2 text-xs sm:text-sm font-semibold text-[#b55233] hover:underline"
                >
                  ← Continue shopping cards &amp; gifts
                </Link>
              </div>
            </div>

            {/* Order Summary Sidebar */}
            <div className="flex flex-col gap-6">
              <div className="rounded-2xl border border-[#ece2d8] bg-[#fffcf8] p-6 shadow-sm">
                <h2 className="font-heading text-xl font-bold text-[#1e232e] pb-3 border-b border-[#ece2d8]">
                  Order Summary
                </h2>

                {/* Subtotal breakdown */}
                <div className="mt-4 space-y-2.5 text-xs sm:text-sm text-[#545b6a]">
                  <div className="flex justify-between">
                    <span>Subtotal</span>
                    <span className="font-semibold text-[#1e232e]">${subtotal.toFixed(2)}</span>
                  </div>

                  {appliedPromo && (
                    <div className="flex justify-between text-[#2f5c42]">
                      <span>Discount ({appliedPromo.code})</span>
                      <span className="font-semibold">-${discountAmount.toFixed(2)}</span>
                    </div>
                  )}

                  <div className="flex justify-between">
                    <span>Shipping</span>
                    <span className="font-semibold text-[#1e232e]">
                      {shippingCost === 0 ? "FREE" : `$${shippingCost.toFixed(2)}`}
                    </span>
                  </div>

                  <div className="flex justify-between">
                    <span>Estimated Sales Tax (8%)</span>
                    <span className="font-semibold text-[#1e232e]">${taxAmount.toFixed(2)}</span>
                  </div>
                </div>

                {/* Delivery Options Selector */}
                <div className="mt-5 pt-4 border-t border-[#ece2d8]">
                  <label className="text-xs font-bold uppercase tracking-wider text-[#79808f]">
                    Shipping Speed
                  </label>
                  <div className="mt-2 space-y-2">
                    {[
                      {
                        id: "standard" as const,
                        title: "Standard Mail (2-4 Days)",
                        price: subtotal > 35 ? "FREE" : "$3.50",
                      },
                      {
                        id: "priority" as const,
                        title: "USPS Priority Tracked (1-2 Days)",
                        price: "$5.99",
                      },
                      {
                        id: "express" as const,
                        title: "Express Overnight Courier",
                        price: "$12.99",
                      },
                    ].map((opt) => (
                      <label
                        key={opt.id}
                        className={`flex cursor-pointer items-center justify-between rounded-xl border p-2.5 text-xs transition-all ${
                          shippingMethod === opt.id
                            ? "border-[#1e232e] bg-[#f5f1c9] font-semibold text-[#1e232e]"
                            : "border-[#e2d7ca] bg-white text-[#454c59] hover:bg-[#faf4ec]"
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <input
                            type="radio"
                            name="shippingMethod"
                            checked={shippingMethod === opt.id}
                            onChange={() => setShippingMethod(opt.id)}
                            className="text-[#b55233] focus:ring-[#b55233]"
                          />
                          <span>{opt.title}</span>
                        </div>
                        <span>{opt.price}</span>
                      </label>
                    ))}
                  </div>
                </div>

                {/* Promo Code Input */}
                <div className="mt-5 pt-4 border-t border-[#ece2d8]">
                  <label className="text-xs font-bold uppercase tracking-wider text-[#79808f]">
                    Promo Code
                  </label>
                  <form onSubmit={handleApplyPromo} className="mt-2 flex gap-2">
                    <input
                      type="text"
                      value={promoCode}
                      onChange={(e) => setPromoCode(e.target.value)}
                      placeholder="e.g. MAGIC10"
                      className="w-full rounded-xl border border-[#d5cac0] bg-white px-3 py-1.5 text-xs uppercase tracking-wider text-[#1e232e] placeholder:normal-case placeholder:tracking-normal focus:border-[#b55233] focus:outline-none"
                    />
                    <button
                      type="submit"
                      className="rounded-xl border border-[#2b303d] bg-[#2b303d] px-3.5 py-1.5 text-xs font-bold text-white hover:bg-[#15181f] transition-colors"
                    >
                      Apply
                    </button>
                  </form>
                  {promoError && (
                    <p className="mt-1.5 text-[11px] font-medium text-[#b53333]">{promoError}</p>
                  )}
                  {appliedPromo && (
                    <p className="mt-1.5 text-[11px] font-semibold text-[#2f5c42]">
                      ✓ {appliedPromo.percent}% discount applied!
                    </p>
                  )}
                </div>

                {/* Total */}
                <div className="mt-5 pt-4 border-t border-[#ece2d8] flex items-baseline justify-between">
                  <span className="font-heading text-lg font-bold text-[#1e232e]">Total</span>
                  <div className="text-right">
                    <span className="font-heading text-2xl font-bold text-[#1e232e]">
                      ${finalTotal.toFixed(2)}
                    </span>
                    <p className="text-[11px] text-[#848c9c]">Includes all taxes and delivery</p>
                  </div>
                </div>

                {/* Checkout CTA */}
                <div className="mt-6">
                  <Link
                    href="/checkout"
                    className="block w-full text-center rounded-full bg-[#b55233] py-3.5 px-6 text-sm font-bold text-white shadow-xs transition-transform hover:scale-[1.02] active:scale-[0.98]"
                  >
                    Proceed to Checkout
                  </Link>
                </div>
              </div>

              {/* Satisfaction Guarantee Notice */}
              <div className="rounded-2xl border border-[#e5dcd1] bg-[#fffaf5] p-4 text-xs text-[#6a7180] space-y-2">
                <div className="flex items-center gap-2">
                  <span className="text-[#3a8b57]">✓</span>
                  <span><strong>100% Happiness Guarantee:</strong> Free reprints if not totally delighted.</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-[#3a8b57]">✓</span>
                  <span><strong>Turnkey Mailing:</strong> We stamp and address envelopes for you.</span>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
