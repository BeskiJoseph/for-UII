"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { Breadcrumbs } from "@/components/catalogue/Breadcrumbs";
import { ProductCard } from "@/components/catalogue/ProductCard";
import { getLocalFavorites } from "@/lib/demo-store";
import { getAllProducts, type AnyProduct } from "@/lib/dummy-catalogue";

export default function FavoritesPage() {
  const [favoriteIds, setFavoriteIds] = useState<string[]>([]);
  const [isLoaded, setIsLoaded] = useState(false);

  useEffect(() => {
    setFavoriteIds(getLocalFavorites());
    setIsLoaded(true);

    const handleUpdate = () => {
      setFavoriteIds(getLocalFavorites());
    };

    window.addEventListener("favorites-updated", handleUpdate);
    window.addEventListener("storage", handleUpdate);
    return () => {
      window.removeEventListener("favorites-updated", handleUpdate);
      window.removeEventListener("storage", handleUpdate);
    };
  }, []);

  const allProducts = getAllProducts();
  const favoritedProducts = allProducts.filter((p) => favoriteIds.includes(p.id));

  return (
    <div className="min-h-screen bg-[#fbf5ee] text-[#1e232e]">
      <div className="mx-auto max-w-[1340px] px-4 py-8 sm:px-6 lg:px-8">
        <Breadcrumbs items={[{ label: "Your Favorites" }]} />

        <div className="mt-6 flex flex-col justify-between gap-4 border-b border-[#ece2d8] pb-6 sm:flex-row sm:items-end">
          <div>
            <h1 className="font-heading text-3xl sm:text-4xl font-bold tracking-tight text-[#1a1f2c]">
              Your Favorites
            </h1>
            <p className="mt-1.5 text-sm sm:text-base text-[#616876]">
              Keep track of designs, artisan stationery, and gifts you love.
            </p>
          </div>
          <p className="text-xs sm:text-sm font-medium text-[#7d8492]">
            {favoritedProducts.length} {favoritedProducts.length === 1 ? "saved item" : "saved items"}
          </p>
        </div>

        {/* Content */}
        <div className="mt-8">
          {!isLoaded ? (
            <div className="py-20 text-center text-sm text-[#7e8594]">Loading your favorites...</div>
          ) : favoritedProducts.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-20 px-4 text-center">
              <div className="flex h-16 w-16 items-center justify-center rounded-full bg-[#faece0] text-[#b55233] mb-4">
                <svg className="h-8 w-8" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.8">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z" />
                </svg>
              </div>
              <h2 className="font-heading text-2xl font-bold text-[#1e232e]">Your favorites list is empty</h2>
              <p className="mt-1.5 max-w-md text-sm text-[#676e7d]">
                Tap the heart icon on any card, stationery set, or corporate design to save it here for later.
              </p>
              <div className="mt-6 flex flex-wrap gap-3 justify-center">
                <Link
                  href="/cards"
                  className="rounded-full bg-[#b55233] px-6 py-2.5 text-xs sm:text-sm font-bold text-white shadow-xs transition-transform hover:scale-105 active:scale-95"
                >
                  Explore Cards
                </Link>
                <Link
                  href="/gifts"
                  className="rounded-full border border-[#2b303d] px-6 py-2.5 text-xs sm:text-sm font-bold text-[#2b303d] hover:bg-black/5 transition-colors"
                >
                  Explore Gifts
                </Link>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 border-t border-l border-[#ece2d8]">
              {favoritedProducts.map((product) => (
                <div key={product.id} className="border-r border-b border-[#ece2d8] bg-[#fffcf8]">
                  <ProductCard product={product} />
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
