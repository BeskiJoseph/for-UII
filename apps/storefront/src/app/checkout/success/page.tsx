"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";

function SuccessContent() {
  const searchParams = useSearchParams();
  const orderNumber = searchParams.get("orderNumber") || "MM-2026-9844";

  return (
    <div className="min-h-screen bg-[#fbf5ee] text-[#1e232e] py-16 px-4 sm:px-6">
      <div className="mx-auto max-w-xl text-center">
        {/* Animated Celebration Badge */}
        <div className="mx-auto mb-6 flex h-20 w-20 items-center justify-center rounded-full bg-[#faece0] text-[#b55233] shadow-inner">
          <svg className="h-10 w-10" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.2">
            <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
          </svg>
        </div>

        <p className="text-xs font-bold uppercase tracking-widest text-[#556b57]">
          Thank you for your order!
        </p>

        <h1 className="font-heading mt-2 text-3xl sm:text-4xl font-bold tracking-tight text-[#1a1f2c]">
          Your message is on its way.
        </h1>

        <p className="mt-3 text-sm sm:text-base text-[#565d6c]">
          We have received your order <strong className="text-[#1e232e]">{orderNumber}</strong> and will begin preparing your premium cards immediately.
        </p>

        {/* Timeline Preview */}
        <div className="mt-8 rounded-2xl border border-[#ece2d8] bg-[#fffcf8] p-6 text-left shadow-2xs">
          <h2 className="font-heading text-base font-bold text-[#1e232e] pb-3 border-b border-[#ece2d8]">
            Estimated Delivery Timeline
          </h2>
          <div className="mt-4 space-y-4 text-xs sm:text-sm">
            <div className="flex items-center gap-3">
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#2f5c42] text-[10px] text-white">✓</span>
              <div>
                <p className="font-bold text-[#1e232e]">Order Received &amp; Verified</p>
                <p className="text-[#888f9e]">Today</p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#e8dec9] text-[10px] text-[#786c55]">2</span>
              <div>
                <p className="font-semibold text-[#1e232e]">Heavyweight Cotton Letterpress Printing</p>
                <p className="text-[#888f9e]">Within 24 hours</p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#e8dec9] text-[10px] text-[#786c55]">3</span>
              <div>
                <p className="font-semibold text-[#1e232e]">Custom Wax Sealing &amp; Hand-Addressed Postage</p>
                <p className="text-[#888f9e]">Within 48 hours</p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#e8dec9] text-[10px] text-[#786c55]">4</span>
              <div>
                <p className="font-semibold text-[#1e232e]">Delivered to Recipient&apos;s Mailbox</p>
                <p className="text-[#888f9e]">Estimated 3–5 business days</p>
              </div>
            </div>
          </div>
        </div>

        {/* Next Action Buttons */}
        <div className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-3">
          <Link
            href="/account/orders"
            className="w-full sm:w-auto rounded-full bg-[#b55233] px-7 py-3 text-sm font-bold text-white shadow-xs transition-transform hover:scale-105 active:scale-95"
          >
            Track in My Account
          </Link>
          <Link
            href="/cards"
            className="w-full sm:w-auto rounded-full border border-[#1e232e] bg-transparent px-7 py-3 text-sm font-bold text-[#1e232e] hover:bg-black/5 transition-colors"
          >
            Continue Browsing
          </Link>
        </div>
      </div>
    </div>
  );
}

export default function OrderSuccessPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#fbf5ee] p-12 text-center text-sm text-[#737a88]">Loading confirmation...</div>}>
      <SuccessContent />
    </Suspense>
  );
}
