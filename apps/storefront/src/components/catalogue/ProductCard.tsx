"use client";

import Link from "next/link";
import Image from "next/image";
import { FavoriteButton } from "./FavoriteButton";
import type { AnyProduct, CardProduct, GiftProduct, BusinessProduct } from "@/lib/dummy-catalogue";

interface ProductCardProps {
  product: AnyProduct;
  viewMode?: "grid" | "compact";
}

export function ProductCard({ product, viewMode = "grid" }: ProductCardProps) {
  const isCard = product.section === "cards";
  const isGift = product.section === "gifts";
  const isBusiness = product.section === "business";

  const cardProduct = isCard ? (product as CardProduct) : null;
  const giftProduct = isGift ? (product as GiftProduct) : null;
  const businessProduct = isBusiness ? (product as BusinessProduct) : null;

  return (
    <div className="group relative flex flex-col justify-between h-full p-4 sm:p-6 transition-all hover:bg-[#fffdfa]">
      {/* Top action row: Badges on left, Favorite on right */}
      <div className="flex items-center justify-between gap-2 z-10 w-full min-h-[24px]">
        <div>
          {product.badge && (
            <span className="inline-block rounded-full bg-[#faece0] px-2.5 py-0.5 text-[10px] font-bold tracking-wide uppercase text-[#b55233]">
              {product.badge}
            </span>
          )}
          {cardProduct?.isBestseller && (
            <span className="inline-block rounded-full bg-[#f4ebd0] px-2.5 py-0.5 text-[10px] font-bold tracking-wide uppercase text-[#7a5b15]">
              Bestseller
            </span>
          )}
          {giftProduct?.isPersonalizable && (
            <span className="inline-block rounded-full bg-[#e8f1ec] px-2.5 py-0.5 text-[10px] font-semibold text-[#2f5c42]">
              Personalizable
            </span>
          )}
        </div>
        <FavoriteButton productId={product.id} size="sm" />
      </div>

      {/* Main Clickable Link Area */}
      <Link
        href={`/product/${product.slug}`}
        className="flex flex-1 flex-col items-center justify-between text-center focus:outline-none"
      >
        {/* Product Visual Mockup */}
        <div className="relative my-auto flex w-full items-center justify-center py-2 sm:py-4">
          <div
            className={`relative overflow-hidden rounded-sm transition-transform duration-300 group-hover:scale-[1.02] ${
              cardProduct?.orientation === "horizontal"
                ? "aspect-[7/5] w-[92%] sm:w-[88%]"
                : "aspect-[5/7] w-[75%] sm:w-[70%]"
            } ${
              !isCard ? "aspect-[4/3] w-[88%]" : ""
            } shadow-[0_4px_16px_rgba(0,0,0,0.08)] bg-white border border-black/5`}
          >
            <Image
              src={product.image}
              alt={product.title}
              fill
              className="object-cover object-center"
              sizes="(max-width: 640px) 45vw, (max-width: 1024px) 30vw, 22vw"
              loading="lazy"
            />
          </div>
        </div>

        {/* Text Details (Postable Reference Style) */}
        <div className="mt-3.5 w-full flex flex-col items-center">
          <h3 className="font-heading text-[0.95rem] sm:text-base font-bold text-[#111111] line-clamp-1 group-hover:text-[#b55233] transition-colors">
            {product.title}
          </h3>

          {/* Subtitle / Artist */}
          {cardProduct && (
            <p className="mt-1 text-xs text-[#666666] line-clamp-1">
              {cardProduct.artist}
            </p>
          )}
          {giftProduct && (
            <>
              <p className="mt-1 text-xs text-[#666666] line-clamp-1">
                {giftProduct.subtitle}
              </p>
              <span className="mt-1.5 text-xs font-semibold text-[#111]">
                ${product.price.toFixed(2)}
              </span>
            </>
          )}
          {businessProduct && (
            <>
              <p className="mt-1 text-xs text-[#666666] line-clamp-1">
                Min {businessProduct.minQuantity} cards · From ${businessProduct.pricePerUnit.toFixed(2)} ea
              </p>
              <span className="mt-1.5 text-xs font-semibold text-[#111]">
                From ${product.price.toFixed(2)}
              </span>
            </>
          )}
        </div>
      </Link>
    </div>
  );
}

/**
 * Special Blank Card Component for the 1st position in the Cards grid
 * (Exact match to Postable reference screenshot!)
 */
export function BlankCardPrompt() {
  return (
    <div className="relative flex flex-col items-center justify-between h-full p-4 sm:p-6 text-center">
      {/* Spacer to align with top badges */}
      <div className="min-h-[24px] w-full" />

      {/* Blank Card Mockup */}
      <div className="relative my-auto flex w-full items-center justify-center py-2 sm:py-4">
        <div className="relative flex aspect-[5/7] w-[75%] sm:w-[70%] items-center justify-center rounded-sm border border-black/10 bg-white shadow-[0_4px_16px_rgba(0,0,0,0.08)] p-4">
          <p className="font-heading text-sm sm:text-base font-bold leading-tight tracking-tight text-[#111111]">
            Your
            <br />
            image
            <br />
            here
          </p>
        </div>
      </div>

      {/* Details & CTA Button */}
      <div className="mt-3.5 w-full flex flex-col items-center">
        <h3 className="font-heading text-[0.95rem] sm:text-base font-bold text-[#111111]">
          Blank card
        </h3>
        <p className="mt-1 text-xs sm:text-sm text-[#666666] max-w-[200px] leading-snug">
          A blank card for your photo or design.
        </p>

        <Link
          href="/cards/upload"
          className="mt-3.5 inline-flex items-center justify-center rounded-full border border-black bg-[#ecf8a8] px-7 py-2 text-xs sm:text-sm font-bold text-black shadow-none transition-transform hover:bg-[#e0f188] active:scale-95"
        >
          Get started
        </Link>
      </div>
    </div>
  );
}
