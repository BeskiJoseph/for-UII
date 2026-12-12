"use client";

import { useState } from "react";
import Link from "next/link";
import { Breadcrumbs } from "@/components/catalogue/Breadcrumbs";

interface FAQItem {
  q: string;
  a: string;
  category: string;
}

const FAQ_DATA: FAQItem[] = [
  {
    category: "Ordering & Personalization",
    q: "How does Magical Mails work?",
    a: "You select a card design or gift, customize it with your own words and photos using our editor, enter the recipient's mailing address, and choose a send date. We print your card on luxury paper, seal it in an envelope with real postage, and drop it in the mail for you.",
  },
  {
    category: "Ordering & Personalization",
    q: "Can I schedule cards to be sent months in advance?",
    a: "Yes! You can design and schedule birthday, anniversary, or holiday cards up to 365 days in advance. We hold the order and print and mail it automatically so it arrives right on time.",
  },
  {
    category: "Ordering & Personalization",
    q: "Do you use real handwriting or computer fonts?",
    a: "We offer both! We use proprietary robotic ballpoint pens that vary ink pressure and letter spacing to replicate organic human handwriting. You can also upload your own real signature.",
  },
  {
    category: "Printing & Paper",
    q: "What paper stocks do you print on?",
    a: "We exclusively print on luxury 300gsm to 400gsm heavyweight stocks. Our flagship paper is 100% recycled Cotton Rag with a tactile, velvety tooth. We also offer Mohawk Superfine Silk Matte and Pearl Shimmer finishes.",
  },
  {
    category: "Printing & Paper",
    q: "Are matching envelopes included?",
    a: "Yes, every greeting card includes a complimentary matching heavy-weight Euro-flap envelope. We can also add hand-stamped wax seals upon request.",
  },
  {
    category: "Shipping & Postage",
    q: "How fast are cards delivered?",
    a: "Standard first-class delivery typically takes 2 to 4 business days within the United States. Priority Tracked delivery takes 1 to 2 business days. International delivery is available to over 180 countries.",
  },
  {
    category: "Shipping & Postage",
    q: "Can cards be mailed directly to me instead of my recipients?",
    a: "Absolutely. During checkout, you can choose 'Deliver to Me in Bulk' with extra envelopes so you can hand them out in person.",
  },
  {
    category: "Business & Corporate",
    q: "Do you offer bulk company accounts and HRIS syncing?",
    a: "Yes! Our Magical Mails for Business platform allows automated employee birthday and anniversary mailings via CSV upload or integrations with Gusto, BambooHR, and Rippling.",
  },
];

export default function FAQsPage() {
  const [openIdx, setOpenIdx] = useState<number | null>(0);
  const [activeCategory, setActiveCategory] = useState<string>("All");

  const categories = ["All", "Ordering & Personalization", "Printing & Paper", "Shipping & Postage", "Business & Corporate"];

  const filtered = activeCategory === "All" ? FAQ_DATA : FAQ_DATA.filter((f) => f.category === activeCategory);

  return (
    <div className="min-h-screen bg-[#fbf5ee] text-[#1e232e]">
      <div className="mx-auto max-w-[1000px] px-4 py-8 sm:px-6 lg:px-8">
        <Breadcrumbs items={[{ label: "Frequently Asked Questions" }]} />

        <div className="mt-6 border-b border-[#ece2d8] pb-6">
          <p className="text-xs font-bold uppercase tracking-widest text-[#556b57]">
            Answers &amp; Guidance
          </p>
          <h1 className="font-heading mt-2 text-3xl sm:text-5xl font-bold tracking-tight text-[#1a1f2c]">
            Frequently Asked Questions
          </h1>
          <p className="mt-2 text-sm sm:text-base text-[#616876]">
            Everything you need to know about our luxury papers, custom handwriting, and postage.
          </p>
        </div>

        {/* Category Pills */}
        <div className="mt-8 flex flex-wrap gap-2">
          {categories.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => {
                setActiveCategory(c);
                setOpenIdx(null);
              }}
              className={`rounded-full px-4 py-1.5 text-xs font-bold transition-all ${
                activeCategory === c
                  ? "bg-[#1e232e] text-white"
                  : "bg-[#fffcf8] border border-[#d5cac0] text-[#4b5262] hover:bg-[#f6eee2]"
              }`}
            >
              {c}
            </button>
          ))}
        </div>

        {/* FAQ Accordion */}
        <div className="mt-8 space-y-3">
          {filtered.map((item, idx) => {
            const isOpen = openIdx === idx;
            return (
              <div
                key={idx}
                className="rounded-2xl border border-[#ece2d8] bg-[#fffcf8] transition-all overflow-hidden shadow-2xs"
              >
                <button
                  type="button"
                  onClick={() => setOpenIdx(isOpen ? null : idx)}
                  className="flex w-full items-center justify-between p-5 text-left font-heading text-base sm:text-lg font-bold text-[#1e232e] hover:text-[#b55233]"
                >
                  <span>{item.q}</span>
                  <span className="text-xl font-mono text-[#b55233]">
                    {isOpen ? "−" : "+"}
                  </span>
                </button>
                {isOpen && (
                  <div className="px-5 pb-5 text-xs sm:text-sm leading-relaxed text-[#596070] border-t border-[#f2e7db] pt-3">
                    {item.a}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Still have questions banner */}
        <div className="mt-12 rounded-3xl border border-[#e2d5c5] bg-[#fffaf5] p-6 text-center">
          <p className="font-heading text-lg font-bold text-[#1e232e]">Have a specific question not listed here?</p>
          <p className="mt-1 text-xs text-[#6e7584]">Our customer care specialists are happy to help.</p>
          <Link
            href="/contact"
            className="mt-4 inline-block rounded-full bg-[#b55233] px-6 py-2.5 text-xs font-bold text-white shadow-xs"
          >
            Contact Customer Care
          </Link>
        </div>
      </div>
    </div>
  );
}
