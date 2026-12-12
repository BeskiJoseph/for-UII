import type { Metadata } from "next";
import { Suspense } from "react";
import { ProductListingPage } from "@/components/catalogue/ProductListingPage";

export const metadata: Metadata = {
  title: "Gifts & Keepsakes | Magical Mails",
  description: "Curated artisan stationery, personalised keepsakes, and thoughtful care packages delivered with care.",
};

export default function GiftsPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#fbf5ee] p-8 text-center text-sm text-[#737a88]">
          Loading gifts...
        </div>
      }
    >
      <ProductListingPage section="gifts" />
    </Suspense>
  );
}
