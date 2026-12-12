import type { Metadata } from "next";
import { Suspense } from "react";
import { ProductListingPage } from "@/components/catalogue/ProductListingPage";

export const metadata: Metadata = {
  title: "Business | Magical Mails for Companies",
  description: "Foster genuine client relationships and celebrate team milestones with automated handwritten-style cards and custom business stationery.",
};

export default function BusinessPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#fbf5ee] p-8 text-center text-sm text-[#737a88]">
          Loading business solutions...
        </div>
      }
    >
      <ProductListingPage section="business" />
    </Suspense>
  );
}
