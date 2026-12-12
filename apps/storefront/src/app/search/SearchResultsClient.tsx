"use client";

import { useState, useMemo } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import Link from "next/link";
import { Breadcrumbs } from "@/components/catalogue/Breadcrumbs";
import { ProductGrid } from "@/components/catalogue/ProductGrid";
import {
  getAllProducts,
  type AnyProduct,
} from "@/lib/dummy-catalogue";
import { addRecentSearch } from "@/lib/demo-store";

const POPULAR_SEARCHES = [
  "Thanksgiving",
  "Wildflower",
  "Letterpress",
  "Birthday",
  "Baby Shower",
  "Corporate",
  "Stationery Box",
  "Sympathy",
];

export function SearchResultsClient() {
  const searchParams = useSearchParams();
  const router = useRouter();

  const queryParam = searchParams.get("q") || searchParams.get("query") || "";
  const [searchTerm, setSearchTerm] = useState(queryParam);
  const [activeSection, setActiveSection] = useState<"all" | "cards" | "gifts" | "business">("all");

  const allProducts = useMemo(() => getAllProducts(), []);

  const results = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return allProducts;

    return allProducts.filter((product) => {
      if (activeSection !== "all" && product.section !== activeSection) {
        return false;
      }
      const titleMatch = product.title.toLowerCase().includes(q);
      const descMatch = product.description.toLowerCase().includes(q);
      const artistMatch = "artist" in product && (product as any).artist?.toLowerCase().includes(q);
      const occasionMatch = "occasions" in product && (product as any).occasions?.some((o: string) => o.toLowerCase().includes(q));
      const categoryMatch = "category" in product && (product as any).category?.toLowerCase().includes(q);
      const subMatch = "subcategory" in product && (product as any).subcategory?.toLowerCase().includes(q);
      return titleMatch || descMatch || artistMatch || occasionMatch || categoryMatch || subMatch;
    });
  }, [searchTerm, activeSection, allProducts]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchTerm.trim()) {
      addRecentSearch(searchTerm.trim());
      router.push(`/search?q=${encodeURIComponent(searchTerm.trim())}`);
    }
  };

  const handleQuickSearch = (term: string) => {
    setSearchTerm(term);
    addRecentSearch(term);
    router.push(`/search?q=${encodeURIComponent(term)}`);
  };

  const counts = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    const base = q
      ? allProducts.filter((p) => {
          const t = p.title.toLowerCase().includes(q) || p.description.toLowerCase().includes(q);
          const a = "artist" in p && (p as any).artist?.toLowerCase().includes(q);
          const o = "occasions" in p && (p as any).occasions?.some((x: string) => x.toLowerCase().includes(q));
          return t || a || o;
        })
      : allProducts;

    return {
      all: base.length,
      cards: base.filter((p) => p.section === "cards").length,
      gifts: base.filter((p) => p.section === "gifts").length,
      business: base.filter((p) => p.section === "business").length,
    };
  }, [searchTerm, allProducts]);

  return (
    <div className="min-h-screen bg-[#fbf5ee] text-[#1e232e]">
      <div className="mx-auto max-w-[1340px] px-4 py-8 sm:px-6 lg:px-8">
        {/* Breadcrumbs */}
        <Breadcrumbs
          items={[
            { label: "Search" },
            ...(searchTerm ? [{ label: `“${searchTerm}”` }] : []),
          ]}
        />

        {/* Search Input Hero */}
        <div className="mt-6 max-w-2xl">
          <h1 className="font-heading text-3xl sm:text-4xl font-bold tracking-tight text-[#1a1f2c]">
            {searchTerm ? `Search Results for “${searchTerm}”` : "Search Catalogue"}
          </h1>
          <p className="mt-1.5 text-sm sm:text-base text-[#616876]">
            Find personalised greeting cards, curated keepsakes, and corporate correspondence.
          </p>

          <form onSubmit={handleSearchSubmit} className="mt-5 flex gap-2">
            <div className="relative flex-1">
              <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#7e8594]">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <circle cx="11" cy="11" r="8" />
                  <line x1="21" y1="21" x2="16.65" y2="16.65" />
                </svg>
              </span>
              <input
                type="search"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search by occasion, artist, product type, or keyword..."
                className="w-full rounded-full border border-[#d5cac0] bg-white py-3 pl-11 pr-4 text-sm text-[#1e232e] placeholder:text-[#888f9e] shadow-2xs focus:border-[#b55233] focus:outline-none focus:ring-1 focus:ring-[#b55233]"
              />
            </div>
            <button
              type="submit"
              className="rounded-full bg-[#b55233] px-6 py-3 text-sm font-semibold text-white shadow-xs transition-transform hover:scale-105 active:scale-95"
            >
              Search
            </button>
          </form>

          {/* Popular searches quick pills */}
          <div className="mt-3.5 flex flex-wrap items-center gap-1.5 text-xs text-[#737a88]">
            <span className="font-semibold uppercase tracking-wider text-[#9198a6] mr-1">Trending:</span>
            {POPULAR_SEARCHES.map((term) => (
              <button
                key={term}
                type="button"
                onClick={() => handleQuickSearch(term)}
                className="rounded-full border border-[#e4d8cc] bg-[#fffaf5] px-3 py-1 font-medium text-[#2f3542] hover:bg-[#f5ebd7] hover:border-[#cbbead] transition-colors"
              >
                {term}
              </button>
            ))}
          </div>
        </div>

        {/* Section Tabs */}
        <div className="mt-8 border-b border-[#ece2d8] flex items-center gap-3 overflow-x-auto pb-px">
          {[
            { id: "all" as const, label: "All Items", count: counts.all },
            { id: "cards" as const, label: "Cards", count: counts.cards },
            { id: "gifts" as const, label: "Gifts", count: counts.gifts },
            { id: "business" as const, label: "Business", count: counts.business },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveSection(tab.id)}
              className={`flex items-center gap-2 border-b-2 py-3 px-3 text-sm font-semibold transition-colors whitespace-nowrap ${
                activeSection === tab.id
                  ? "border-[#b55233] text-[#b55233]"
                  : "border-transparent text-[#616876] hover:text-[#1e232e]"
              }`}
            >
              <span>{tab.label}</span>
              <span className="rounded-full bg-[#f4e8dc] px-2 py-0.5 text-xs text-[#7e5c46]">
                {tab.count}
              </span>
            </button>
          ))}
        </div>

        {/* Results Grid */}
        <div className="mt-6">
          {results.length === 0 ? (
            <div className="py-16 text-center">
              <p className="font-heading text-xl font-bold text-[#1e232e]">No matching items found</p>
              <p className="mt-1 text-sm text-[#737a88]">
                We couldn&apos;t find anything matching &ldquo;{searchTerm}&rdquo;. Try another term or browse popular categories below.
              </p>
              <div className="mt-6 flex justify-center gap-3">
                <Link href="/cards" className="rounded-full bg-[#b55233] px-6 py-2.5 text-xs font-bold text-white">
                  Browse All Cards
                </Link>
                <Link href="/gifts" className="rounded-full border border-[#2b303d] px-6 py-2.5 text-xs font-bold text-[#2b303d]">
                  Browse Gifts
                </Link>
              </div>
            </div>
          ) : (
            <ProductGrid
              products={results}
              section={activeSection === "all" ? "cards" : activeSection}
              showBlankCardPrompt={false}
            />
          )}
        </div>
      </div>
    </div>
  );
}
