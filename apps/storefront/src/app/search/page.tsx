import { Suspense } from "react";
import type { Metadata } from "next";
import { SearchResultsClient } from "./SearchResultsClient";

export const metadata: Metadata = {
  title: "Search Results | Magical Mails",
  description: "Search personalised cards, curated gifts, and business stationery.",
};

export default function SearchPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#fbf5ee] p-12 text-center text-sm text-[#737a88]">
          Searching Magical Mails catalogue...
        </div>
      }
    >
      <SearchResultsClient />
    </Suspense>
  );
}
