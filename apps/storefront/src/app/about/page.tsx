import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import { Breadcrumbs } from "@/components/catalogue/Breadcrumbs";

export const metadata: Metadata = {
  title: "About Us | Magical Mails",
  description: "Learn about the craft, paper heritage, and mission behind Magical Mails.",
};

export default function AboutPage() {
  return (
    <div className="min-h-screen bg-[#fbf5ee] text-[#1e232e]">
      <div className="mx-auto max-w-[1140px] px-4 py-8 sm:px-6 lg:px-8">
        <Breadcrumbs items={[{ label: "About Us" }]} />

        {/* Hero */}
        <div className="mt-8 text-center max-w-3xl mx-auto">
          <p className="text-xs font-bold uppercase tracking-widest text-[#556b57]">
            The Art of Personal Touch
          </p>
          <h1 className="font-heading mt-3 text-4xl sm:text-6xl font-bold tracking-tight text-[#1a1f2c]">
            Real Paper. Real Pens. Genuine Connection.
          </h1>
          <p className="mt-4 text-base sm:text-lg leading-relaxed text-[#596071]">
            We started Magical Mails with a simple belief: in an era of ephemeral notifications and overflowing inboxes, receiving a tactile, heavyweight letter in the mailbox remains one of the warmest feelings on Earth.
          </p>
        </div>

        {/* Visual Showcase */}
        <div className="mt-12 relative aspect-[21/9] w-full overflow-hidden rounded-3xl border border-[#ece2d8] shadow-md bg-white">
          <Image
            src="/images/hero-cards-gift.png"
            alt="Handcrafted stationery and wax-sealed envelopes"
            fill
            className="object-cover"
          />
        </div>

        {/* 3 Pillars */}
        <div className="mt-16 grid gap-8 sm:grid-cols-3">
          <div className="rounded-2xl border border-[#ece2d8] bg-[#fffcf8] p-6 shadow-2xs">
            <span className="text-2xl mb-3 block">🌿</span>
            <h2 className="font-heading text-xl font-bold text-[#1e232e]">FSC-Certified Papers</h2>
            <p className="mt-2 text-xs sm:text-sm leading-relaxed text-[#5f6674]">
              We source archival 300–400gsm cotton rag and Mohawk Superfine paper stocks produced with 100% wind energy and zero chlorine bleaching.
            </p>
          </div>

          <div className="rounded-2xl border border-[#ece2d8] bg-[#fffcf8] p-6 shadow-2xs">
            <span className="text-2xl mb-3 block">✒️</span>
            <h2 className="font-heading text-xl font-bold text-[#1e232e]">Precision Robotic Pens</h2>
            <p className="mt-2 text-xs sm:text-sm leading-relaxed text-[#5f6674]">
              Our technology uses authentic ballpoint pens with realistic ink pressure variations and organic calligraphy, creating letters that feel deeply personal.
            </p>
          </div>

          <div className="rounded-2xl border border-[#ece2d8] bg-[#fffcf8] p-6 shadow-2xs">
            <span className="text-2xl mb-3 block">📬</span>
            <h2 className="font-heading text-xl font-bold text-[#1e232e]">Direct-to-Mailbox</h2>
            <p className="mt-2 text-xs sm:text-sm leading-relaxed text-[#5f6674]">
              Skip the trip to the post office. We print, stamp with curated vintage-style stamps, and drop into the mailbox on your exact requested delivery date.
            </p>
          </div>
        </div>

        {/* Callout CTA */}
        <div className="mt-16 rounded-3xl border border-[#e2d5c5] bg-[#fff8f0] p-8 sm:p-12 text-center">
          <h2 className="font-heading text-2xl sm:text-4xl font-bold text-[#1a1f2c]">
            Ready to send a little magic?
          </h2>
          <p className="mt-2 max-w-xl mx-auto text-sm sm:text-base text-[#616876]">
            Choose from hundreds of artist-designed greetings or craft your own from scratch.
          </p>
          <div className="mt-6 flex justify-center gap-3">
            <Link
              href="/cards"
              className="rounded-full bg-[#b55233] px-7 py-3 text-sm font-bold text-white shadow-xs transition-transform hover:scale-105 active:scale-95"
            >
              Start Designing
            </Link>
            <Link
              href="/artists"
              className="rounded-full border border-[#2b303d] px-7 py-3 text-sm font-bold text-[#2b303d] hover:bg-black/5 transition-colors"
            >
              Meet Our Artists
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
