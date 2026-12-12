import type { Metadata } from "next";
import { Suspense } from "react";
import { ProductListingPage } from "@/components/catalogue/ProductListingPage";

export const metadata: Metadata = {
  title: "New Arrivals | Magical Mails",
  description: "Fresh designs, seasonal additions, and newly minted artisan paper goods.",
};

export default function NewArrivalsPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#fbf5ee] p-12 text-center text-sm text-[#737a88]">Loading new arrivals...</div>}>
      <ProductListingPage
        section="cards"
        initialTitle="New Arrivals"
        initialDescription="Discover the latest holiday releases, fresh artist collaborations, and newly designed formats."
      />
    </Suspense>
  );
}
