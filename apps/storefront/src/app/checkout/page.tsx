"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import { Breadcrumbs } from "@/components/catalogue/Breadcrumbs";
import { useLocalCart, createLocalOrder } from "@/lib/demo-store";

export default function CheckoutPage() {
  const router = useRouter();
  const { items, subtotal, isLoaded } = useLocalCart();

  // Form State
  const [email, setEmail] = useState("alexandra.sterling@example.com");
  const [phone, setPhone] = useState("+1 (555) 349-8291");
  const [fullName, setFullName] = useState("Alexandra Sterling");
  const [street, setStreet] = useState("742 Evergreen Terrace");
  const [apt, setApt] = useState("");
  const [city, setCity] = useState("Springfield");
  const [state, setState] = useState("OR");
  const [zip, setZip] = useState("97477");
  const [country, setCountry] = useState("United States");
  const [deliveryMethod, setDeliveryMethod] = useState("Free First-Class Mail (2-4 Days)");
  const [paymentMethod, setPaymentMethod] = useState<"card" | "apple" | "paypal">("card");

  // Card fields
  const [cardNumber, setCardNumber] = useState("4242 •••• •••• 4242");
  const [cardExp, setCardExp] = useState("12/28");
  const [cardCvc, setCardCvc] = useState("384");

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState("");

  const shippingCost = subtotal > 35 ? 0 : 3.50;
  const discountAmount = subtotal > 0 ? (subtotal * 0.1) : 0; // 10% welcome promo
  const taxAmount = (subtotal - discountAmount) * 0.08;
  const finalTotal = Math.max(0, subtotal - discountAmount + shippingCost + taxAmount);

  const handleSubmitOrder = (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    if (!fullName.trim() || !street.trim() || !city.trim() || !zip.trim() || !email.trim()) {
      setError("Please complete all required shipping address fields.");
      return;
    }

    if (items.length === 0) {
      setError("Your cart is empty. Please add items before placing an order.");
      return;
    }

    setIsSubmitting(true);

    setTimeout(() => {
      const order = createLocalOrder({
        items,
        subtotal,
        shipping: shippingCost,
        tax: taxAmount,
        discount: discountAmount,
        total: finalTotal,
        shippingAddress: {
          fullName,
          street,
          apt,
          city,
          state,
          zip,
          country,
        },
        deliveryMethod,
        paymentMethod: paymentMethod === "card" ? "Visa ending in 4242" : paymentMethod === "apple" ? "Apple Pay" : "PayPal",
      });

      router.push(`/checkout/success?orderId=${order.id}&orderNumber=${order.orderNumber}`);
    }, 900);
  };

  if (isLoaded && items.length === 0) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-20 text-center text-[#1e232e]">
        <h1 className="font-heading text-3xl font-bold">Your cart is empty</h1>
        <p className="mt-2 text-[#6c7382]">Add a card or gift to your cart before checking out.</p>
        <Link href="/cards" className="mt-6 inline-block rounded-full bg-[#b55233] px-6 py-2.5 text-sm font-bold text-white">
          Browse Cards
        </Link>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#fbf5ee] text-[#1e232e]">
      <div className="mx-auto max-w-[1240px] px-4 py-8 sm:px-6 lg:px-8">
        <Breadcrumbs items={[{ label: "Cart", href: "/cart" }, { label: "Checkout" }]} />

        <div className="mt-6 border-b border-[#ece2d8] pb-5">
          <h1 className="font-heading text-3xl sm:text-4xl font-bold tracking-tight text-[#1a1f2c]">
            Secure Checkout
          </h1>
          <p className="mt-1 text-sm text-[#676e7d]">
            Enter your delivery information and confirm your personalised order.
          </p>
        </div>

        {error && (
          <div className="mt-4 rounded-xl bg-[#fae5e5] p-3 text-xs font-semibold text-[#b53333]">
            {error}
          </div>
        )}

        <div className="mt-8 grid gap-10 lg:grid-cols-[1fr_420px] lg:gap-14">
          {/* Left Column: Checkout Form */}
          <form onSubmit={handleSubmitOrder} className="space-y-8">
            {/* Step 1: Customer Contact */}
            <div className="rounded-2xl border border-[#ece2d8] bg-[#fffcf8] p-6 shadow-2xs">
              <div className="flex items-center gap-3 pb-3 border-b border-[#ece2d8]">
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#1e232e] text-xs font-bold text-white">
                  1
                </span>
                <h2 className="font-heading text-lg font-bold text-[#1e232e]">
                  Customer Contact
                </h2>
              </div>
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="text-xs font-bold uppercase tracking-wider text-[#79808f]">
                    Email Address *
                  </label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="mt-1.5 w-full rounded-xl border border-[#d5cac0] bg-white px-3.5 py-2 text-sm focus:border-[#b55233] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold uppercase tracking-wider text-[#79808f]">
                    Phone Number (for delivery updates)
                  </label>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="mt-1.5 w-full rounded-xl border border-[#d5cac0] bg-white px-3.5 py-2 text-sm focus:border-[#b55233] focus:outline-none"
                  />
                </div>
              </div>
            </div>

            {/* Step 2: Shipping Address */}
            <div className="rounded-2xl border border-[#ece2d8] bg-[#fffcf8] p-6 shadow-2xs">
              <div className="flex items-center gap-3 pb-3 border-b border-[#ece2d8]">
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#1e232e] text-xs font-bold text-white">
                  2
                </span>
                <h2 className="font-heading text-lg font-bold text-[#1e232e]">
                  Shipping Address
                </h2>
              </div>
              <div className="mt-4 space-y-4">
                <div>
                  <label className="text-xs font-bold uppercase tracking-wider text-[#79808f]">
                    Recipient Full Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="mt-1.5 w-full rounded-xl border border-[#d5cac0] bg-white px-3.5 py-2 text-sm focus:border-[#b55233] focus:outline-none"
                  />
                </div>
                <div className="grid gap-4 sm:grid-cols-3">
                  <div className="sm:col-span-2">
                    <label className="text-xs font-bold uppercase tracking-wider text-[#79808f]">
                      Street Address *
                    </label>
                    <input
                      type="text"
                      required
                      value={street}
                      onChange={(e) => setStreet(e.target.value)}
                      className="mt-1.5 w-full rounded-xl border border-[#d5cac0] bg-white px-3.5 py-2 text-sm focus:border-[#b55233] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-bold uppercase tracking-wider text-[#79808f]">
                      Apt / Suite / Unit
                    </label>
                    <input
                      type="text"
                      value={apt}
                      onChange={(e) => setApt(e.target.value)}
                      className="mt-1.5 w-full rounded-xl border border-[#d5cac0] bg-white px-3.5 py-2 text-sm focus:border-[#b55233] focus:outline-none"
                    />
                  </div>
                </div>
                <div className="grid gap-4 sm:grid-cols-3">
                  <div>
                    <label className="text-xs font-bold uppercase tracking-wider text-[#79808f]">
                      City *
                    </label>
                    <input
                      type="text"
                      required
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      className="mt-1.5 w-full rounded-xl border border-[#d5cac0] bg-white px-3.5 py-2 text-sm focus:border-[#b55233] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-bold uppercase tracking-wider text-[#79808f]">
                      State *
                    </label>
                    <input
                      type="text"
                      required
                      value={state}
                      onChange={(e) => setState(e.target.value)}
                      className="mt-1.5 w-full rounded-xl border border-[#d5cac0] bg-white px-3.5 py-2 text-sm focus:border-[#b55233] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-bold uppercase tracking-wider text-[#79808f]">
                      ZIP / Postal Code *
                    </label>
                    <input
                      type="text"
                      required
                      value={zip}
                      onChange={(e) => setZip(e.target.value)}
                      className="mt-1.5 w-full rounded-xl border border-[#d5cac0] bg-white px-3.5 py-2 text-sm focus:border-[#b55233] focus:outline-none"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Step 3: Payment Method */}
            <div className="rounded-2xl border border-[#ece2d8] bg-[#fffcf8] p-6 shadow-2xs">
              <div className="flex items-center gap-3 pb-3 border-b border-[#ece2d8]">
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#1e232e] text-xs font-bold text-white">
                  3
                </span>
                <h2 className="font-heading text-lg font-bold text-[#1e232e]">
                  Payment Method
                </h2>
              </div>

              <div className="mt-4 grid grid-cols-3 gap-2">
                {[
                  { id: "card" as const, label: "Credit Card", icon: "💳" },
                  { id: "apple" as const, label: "Apple Pay", icon: "" },
                  { id: "paypal" as const, label: "PayPal", icon: "🅿" },
                ].map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setPaymentMethod(m.id)}
                    className={`flex flex-col items-center justify-center rounded-xl border p-3 text-xs font-bold transition-all ${
                      paymentMethod === m.id
                        ? "border-[#1e232e] bg-[#f5f1c9] text-[#1e232e]"
                        : "border-[#e0d6c9] bg-white text-[#4b5262] hover:bg-[#faf4ec]"
                    }`}
                  >
                    <span className="text-lg mb-1">{m.icon}</span>
                    <span>{m.label}</span>
                  </button>
                ))}
              </div>

              {paymentMethod === "card" && (
                <div className="mt-5 space-y-3.5 border-t border-[#ece2d8] pt-4">
                  <div>
                    <label className="text-xs font-bold uppercase tracking-wider text-[#79808f]">
                      Card Number
                    </label>
                    <input
                      type="text"
                      value={cardNumber}
                      onChange={(e) => setCardNumber(e.target.value)}
                      className="mt-1.5 w-full rounded-xl border border-[#d5cac0] bg-white px-3.5 py-2 text-sm focus:border-[#b55233] focus:outline-none"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="text-xs font-bold uppercase tracking-wider text-[#79808f]">
                        Expiration Date
                      </label>
                      <input
                        type="text"
                        value={cardExp}
                        onChange={(e) => setCardExp(e.target.value)}
                        className="mt-1.5 w-full rounded-xl border border-[#d5cac0] bg-white px-3.5 py-2 text-sm focus:border-[#b55233] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="text-xs font-bold uppercase tracking-wider text-[#79808f]">
                        CVC Security Code
                      </label>
                      <input
                        type="text"
                        value={cardCvc}
                        onChange={(e) => setCardCvc(e.target.value)}
                        className="mt-1.5 w-full rounded-xl border border-[#d5cac0] bg-white px-3.5 py-2 text-sm focus:border-[#b55233] focus:outline-none"
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Place Order Button */}
            <div className="pt-2">
              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full rounded-full bg-[#b55233] py-4 px-8 text-base font-bold text-white shadow-md transition-transform hover:scale-[1.01] active:scale-[0.99] disabled:opacity-75"
              >
                {isSubmitting ? "Placing Your Order..." : `Place Order ($${finalTotal.toFixed(2)})`}
              </button>
              <p className="mt-2 text-center text-xs text-[#808796]">
                🔒 256-Bit SSL Encrypted. Simulated demo checkout without live payment charges.
              </p>
            </div>
          </form>

          {/* Right Column: Order Summary Card */}
          <div>
            <div className="sticky top-24 rounded-2xl border border-[#ece2d8] bg-[#fffcf8] p-6 shadow-sm">
              <div className="flex items-center justify-between pb-3 border-b border-[#ece2d8]">
                <h3 className="font-heading text-lg font-bold text-[#1e232e]">
                  Your Items ({items.reduce((s, i) => s + i.quantity, 0)})
                </h3>
                <Link href="/cart" className="text-xs font-semibold text-[#b55233] hover:underline">
                  Edit Cart
                </Link>
              </div>

              {/* Items preview list */}
              <div className="mt-3 max-h-72 overflow-y-auto divide-y divide-[#ece2d8] pr-1">
                {items.map((item) => (
                  <div key={item.id} className="py-3 flex items-center gap-3">
                    <div className="relative h-14 w-12 shrink-0 overflow-hidden rounded-md border border-[#e0d6c8] bg-white">
                      <Image src={item.image} alt={item.title} fill className="object-cover" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-bold text-[#1e232e] truncate">{item.title}</p>
                      <p className="text-[11px] text-[#737a88]">
                        Qty: {item.quantity} · ${item.price.toFixed(2)} ea
                      </p>
                    </div>
                    <span className="text-xs font-bold text-[#1e232e]">
                      ${(item.price * item.quantity).toFixed(2)}
                    </span>
                  </div>
                ))}
              </div>

              {/* Cost breakdown */}
              <div className="mt-4 border-t border-[#ece2d8] pt-4 space-y-2 text-xs text-[#596070]">
                <div className="flex justify-between">
                  <span>Subtotal</span>
                  <span className="font-semibold text-[#1e232e]">${subtotal.toFixed(2)}</span>
                </div>
                <div className="flex justify-between text-[#2f5c42]">
                  <span>Discount (WELCOME10)</span>
                  <span className="font-semibold">-${discountAmount.toFixed(2)}</span>
                </div>
                <div className="flex justify-between">
                  <span>Shipping</span>
                  <span className="font-semibold text-[#1e232e]">
                    {shippingCost === 0 ? "FREE" : `$${shippingCost.toFixed(2)}`}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>Estimated Tax</span>
                  <span className="font-semibold text-[#1e232e]">${taxAmount.toFixed(2)}</span>
                </div>
              </div>

              {/* Final Total */}
              <div className="mt-4 border-t border-[#ece2d8] pt-4 flex items-baseline justify-between">
                <span className="font-heading text-lg font-bold text-[#1e232e]">Total</span>
                <span className="font-heading text-2xl font-bold text-[#1e232e]">
                  ${finalTotal.toFixed(2)}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
