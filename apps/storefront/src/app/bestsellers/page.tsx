import type { Metadata } from "next";
import { Suspense } from "react";
import { ProductListingPage } from "@/components/catalogue/ProductListingPage";

export const metadata: Metadata = {
  title: "Bestsellers | Magical Mails",
  description: "Browse the most-loved greeting cards and customer favorite gifts.",
};

export default function BestsellersPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#fbf5ee] p-12 text-center text-sm text-[#737a88]">Loading bestsellers...</div>}>
      <ProductListingPage
        section="cards"
        initialTitle="Bestsellers"
        initialDescription="Our most beloved letterpress cards, bestselling stationery sets, and favorite gifts."
      />
    </Suspense>
  );
}
