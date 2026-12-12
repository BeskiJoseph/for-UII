"use client";

import { useState } from "react";
import { ProductCard, BlankCardPrompt } from "./ProductCard";
import type { AnyProduct } from "@/lib/dummy-catalogue";

interface ProductGridProps {
  products: AnyProduct[];
  section: "cards" | "gifts" | "business";
  showBlankCardPrompt?: boolean;
  viewMode?: "grid" | "compact";
  onResetFilters?: () => void;
}

export function ProductGrid({
  products,
  section,
  showBlankCardPrompt = true,
  viewMode = "grid",
  onResetFilters,
}: ProductGridProps) {
  const [visibleCount, setVisibleCount] = useState(12);

  const displayedProducts = products.slice(0, visibleCount);
  const hasMore = visibleCount < products.length;

  const handleLoadMore = () => {
    setVisibleCount((prev) => prev + 12);
  };

  if (products.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-20 px-4 text-center">
        <div className="flex h-16 w-16 items-center justify-center rounded-full bg-[#f4e8dc] text-[#b55233] mb-4">
          <svg className="h-8 w-8" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.8">
            <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0zM10 7v3m0 0v3m0-3h3m-3 0H7" />
          </svg>
        </div>
        <h3 className="font-heading text-xl font-bold text-[#1e232e]">
          No designs found
        </h3>
        <p className="mt-1.5 max-w-md text-sm text-[#676e7d]">
          We couldn't find any products matching your chosen filters or search query. Try broadening your criteria.
        </p>
        {onResetFilters && (
          <button
            type="button"
            onClick={onResetFilters}
            className="mt-5 rounded-full bg-[#b55233] px-6 py-2.5 text-xs sm:text-sm font-semibold text-white shadow-xs transition-transform hover:scale-105 active:scale-95"
          >
            Clear all filters
          </button>
        )}
      </div>
    );
  }

  return (
    <div>
      {/* 
        Postable Reference Grid:
        Clean border lines between every column and row!
      */}
      <div
        className={`grid border-l border-[#ece2d8] md:border-l-0 ${
          viewMode === "compact"
            ? "grid-cols-2 md:grid-cols-3 lg:grid-cols-5"
            : "grid-cols-2 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"
        }`}
      >
        {/* Slot 1 for Cards: Blank Card Creator */}
        {section === "cards" && showBlankCardPrompt && (
          <div className="border-r border-b border-[#ece2d8] bg-[#fffcf8]">
            <BlankCardPrompt />
          </div>
        )}

        {/* Product Cards */}
        {displayedProducts.map((product) => (
          <div
            key={product.id}
            className="border-r border-b border-[#ece2d8] bg-[#fffcf8]"
          >
            <ProductCard product={product} viewMode={viewMode} />
          </div>
        ))}
      </div>

      {/* Load More Button */}
      {hasMore && (
        <div className="mt-10 flex flex-col items-center justify-center text-center">
          <p className="text-xs text-[#7e8594] mb-3">
            Showing {displayedProducts.length} of {products.length} products
          </p>
          <button
            type="button"
            onClick={handleLoadMore}
            className="rounded-full border border-[#2b303d] bg-transparent px-8 py-2.5 text-sm font-semibold text-[#1e232e] transition-all hover:bg-[#1e232e] hover:text-white"
          >
            Load more designs
          </button>
        </div>
      )}
    </div>
  );
}
