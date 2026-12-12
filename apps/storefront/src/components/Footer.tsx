"use client";

import Link from "next/link";
import { brand } from "@magicalmails/configuration";

export function Footer() {
  return (
    <footer className="mt-20 border-t border-[#ece2d8] bg-[#f7eee3] text-[#1e232e]">
      {/* Newsletter Bar */}
      <div className="border-b border-[#ece2d8] py-10 sm:py-12">
        <div className="mx-auto max-w-[1340px] px-4 sm:px-6">
          <div className="flex flex-col items-start justify-between gap-6 md:flex-row md:items-center">
            <div className="max-w-md">
              <span className="text-xs font-bold uppercase tracking-widest text-[#b55233]">
                Stay in touch
              </span>
              <h3 className="font-heading mt-1 text-2xl font-bold tracking-tight text-[#1a1f2c] sm:text-3xl">
                Get 15% off your first custom card.
              </h3>
              <p className="mt-1.5 text-sm text-[#5d6371]">
                Receive seasonal design previews, artist spotlights, and thoughtful celebration reminders.
              </p>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                alert("Thank you for subscribing! Your 15% promo code is WELCOME15.");
              }}
              className="flex w-full max-w-md flex-col gap-2.5 sm:flex-row"
            >
              <input
                type="email"
                required
                placeholder="Enter your email address"
                className="w-full rounded-full border border-[#d6cbbe] bg-white px-5 py-3 text-sm text-[#1e232e] placeholder:text-[#888f9e] focus:border-[#b55233] focus:outline-none focus:ring-1 focus:ring-[#b55233]"
              />
              <button
                type="submit"
                className="shrink-0 rounded-full bg-[#1e232e] px-7 py-3 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-[#b55233]"
              >
                Subscribe
              </button>
            </form>
          </div>
        </div>
      </div>

      {/* Main Footer Links */}
      <div className="mx-auto max-w-[1340px] px-4 py-14 sm:px-6 sm:py-16">
        <div className="grid grid-cols-2 gap-8 md:grid-cols-4 lg:gap-12">
          {/* Brand Info */}
          <div className="col-span-2 md:col-span-1">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-[7px] bg-[#b55233] text-white">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
                  <path d="M4 6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6z" fill="currentColor" fillOpacity="0.1" />
                  <path d="M4 7l8 6 8-6" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
                  <path d="M12 13l-4 4m8 0l-4-4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </div>
              <span className="font-heading text-xl font-bold tracking-tight text-[#1e232e]">
                {brand.name}
              </span>
            </div>
            <p className="mt-3 text-sm leading-relaxed text-[#5d6371]">
              Heirloom paper, independent artist designs, and automated white-glove postal delivery for individuals and modern brands.
            </p>
            <div className="mt-4 flex items-center gap-2 text-xs text-[#7d8492]">
              <span className="inline-block h-2 w-2 rounded-full bg-[#3b7e56]" />
              <span>Printed on 100% recycled FSC® certified stock</span>
            </div>
          </div>

          {/* Shop */}
          <div className="flex flex-col gap-2.5">
            <p className="font-heading text-base font-bold text-[#1e232e]">Shop</p>
            <Link className="text-sm text-[#5d6371] hover:text-[#b55233] transition-colors" href="/cards">
              Greeting Cards
            </Link>
            <Link className="text-sm text-[#5d6371] hover:text-[#b55233] transition-colors" href="/cards/holidays">
              Holiday Cards
            </Link>
            <Link className="text-sm text-[#5d6371] hover:text-[#b55233] transition-colors" href="/gifts">
              Curated Gifts
            </Link>
            <Link className="text-sm text-[#5d6371] hover:text-[#b55233] transition-colors" href="/business">
              Corporate & Business
            </Link>
            <Link className="text-sm text-[#5d6371] hover:text-[#b55233] transition-colors" href="/cards/upload">
              Upload Your Image
            </Link>
            <Link className="text-sm text-[#5d6371] hover:text-[#b55233] transition-colors" href="/bestsellers">
              Best Sellers
            </Link>
            <Link className="text-sm text-[#5d6371] hover:text-[#b55233] transition-colors" href="/collections">
              Curated Collections
            </Link>
          </div>

          {/* About & Craft */}
          <div className="flex flex-col gap-2.5">
            <p className="font-heading text-base font-bold text-[#1e232e]">About & Craft</p>
            <Link className="text-sm text-[#5d6371] hover:text-[#b55233] transition-colors" href="/about">
              Our Story
            </Link>
            <Link className="text-sm text-[#5d6371] hover:text-[#b55233] transition-colors" href="/artists">
              Featured Artists
            </Link>
            <Link className="text-sm text-[#5d6371] hover:text-[#b55233] transition-colors" href="/how-it-works">
              How It Works
            </Link>
            <Link className="text-sm text-[#5d6371] hover:text-[#b55233] transition-colors" href="/about#sustainability">
              Sustainability & Paper
            </Link>
            <Link className="text-sm text-[#5d6371] hover:text-[#b55233] transition-colors" href="/business#bulk">
              Corporate Gifting
            </Link>
          </div>

          {/* Customer Care */}
          <div className="flex flex-col gap-2.5">
            <p className="font-heading text-base font-bold text-[#1e232e]">Customer Care</p>
            <Link className="text-sm text-[#5d6371] hover:text-[#b55233] transition-colors" href="/contact">
              Contact & Support
            </Link>
            <Link className="text-sm text-[#5d6371] hover:text-[#b55233] transition-colors" href="/faqs">
              Frequently Asked Questions
            </Link>
            <Link className="text-sm text-[#5d6371] hover:text-[#b55233] transition-colors" href="/legal/shipping">
              Shipping & Delivery
            </Link>
            <Link className="text-sm text-[#5d6371] hover:text-[#b55233] transition-colors" href="/legal/privacy">
              Privacy Policy
            </Link>
            <Link className="text-sm text-[#5d6371] hover:text-[#b55233] transition-colors" href="/legal/terms">
              Terms & Conditions
            </Link>
          </div>
        </div>
      </div>

      {/* Bottom Bar */}
      <div className="border-t border-[#ece2d8] py-6">
        <div className="mx-auto flex max-w-[1340px] flex-col items-center justify-between gap-4 px-4 text-xs text-[#7e8593] sm:flex-row sm:px-6">
          <p>© {new Date().getFullYear()} {brand.name}. All rights reserved.</p>
          <div className="flex items-center gap-6">
            <Link href="/legal/privacy" className="hover:text-[#1e232e]">Privacy</Link>
            <Link href="/legal/terms" className="hover:text-[#1e232e]">Terms</Link>
            <Link href="/legal/shipping" className="hover:text-[#1e232e]">Shipping</Link>
            <Link href="/faqs" className="hover:text-[#1e232e]">FAQs</Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
