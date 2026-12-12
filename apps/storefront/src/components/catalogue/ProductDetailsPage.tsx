"use client";

import { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { Breadcrumbs } from "./Breadcrumbs";
import { FavoriteButton } from "./FavoriteButton";
import { ProductCard } from "./ProductCard";
import { addToLocalCart } from "@/lib/demo-store";
import type {
  AnyProduct,
  CardProduct,
  GiftProduct,
  BusinessProduct,
} from "@/lib/dummy-catalogue";
import { getProductsBySection } from "@/lib/dummy-catalogue";

interface ProductDetailsPageProps {
  product: AnyProduct;
}

export function ProductDetailsPage({ product }: ProductDetailsPageProps) {
  const isCard = product.section === "cards";
  const isGift = product.section === "gifts";
  const isBusiness = product.section === "business";

  const card = isCard ? (product as CardProduct) : null;
  const gift = isGift ? (product as GiftProduct) : null;
  const biz = isBusiness ? (product as BusinessProduct) : null;

  // State
  const [selectedFormat, setSelectedFormat] = useState(card?.format || "folded");
  const [selectedPaper, setSelectedPaper] = useState("300 gsm Cotton Rag");
  const [quantity, setQuantity] = useState(isBusiness ? (biz?.minQuantity || 50) : 1);
  const [activeTab, setActiveTab] = useState<"front" | "inside" | "back">("front");
  const [addedNotice, setAddedNotice] = useState(false);

  // Breadcrumbs
  const breadcrumbs = [
    { label: product.section.charAt(0).toUpperCase() + product.section.slice(1), href: `/${product.section}` },
    ...(card?.category
      ? [{ label: card.category.charAt(0).toUpperCase() + card.category.slice(1), href: `/${product.section}/${card.category}` }]
      : []),
    ...(card?.subcategory
      ? [{ label: card.subcategory.split("-").map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(" "), href: `/${product.section}/${card.category}/${card.subcategory}` }]
      : []),
    { label: product.title },
  ];

  // Price calculations
  let unitPrice = product.price;
  if (biz?.tiers) {
    const tier = biz.tiers.slice().reverse().find((t) => quantity >= t.qty) || biz.tiers[0];
    if (tier) unitPrice = tier.unitPrice;
  }
  const totalPrice = (unitPrice * quantity).toFixed(2);

  // Related products
  const relatedProducts = getProductsBySection(product.section)
    .filter((p) => p.id !== product.id)
    .slice(0, 4);

  const handleAction = () => {
    addToLocalCart({
      productId: product.id,
      productSlug: product.slug,
      title: product.title,
      image: product.image,
      section: product.section,
      price: unitPrice,
      quantity,
      format: isCard ? selectedFormat : (gift?.subtitle || biz?.productType || "Standard"),
      paper: isCard ? selectedPaper : undefined,
    });
    setAddedNotice(true);
    setTimeout(() => setAddedNotice(false), 4000);
  };

  return (
    <div className="min-h-screen bg-[#fbf5ee] text-[#1e232e]">
      <div className="mx-auto max-w-[1340px] px-4 py-6 sm:px-6 sm:py-10">
        {/* Breadcrumb nav */}
        <Breadcrumbs items={breadcrumbs} />

        {/* Product Showcase Grid */}
        <div className="mt-6 grid gap-10 lg:grid-cols-[1.1fr_1fr] lg:gap-14">
          {/* Left Column: Visual Showcase */}
          <div className="flex flex-col items-center">
            {/* Main Stage Preview */}
            <div className="relative flex aspect-square w-full max-w-[540px] items-center justify-center rounded-2xl border border-[#ebe0d3] bg-[#fffcf9] p-8 shadow-sm">
              <div
                className={`relative overflow-hidden rounded-md shadow-xl transition-all duration-300 ${
                  card?.orientation === "horizontal"
                    ? "aspect-[7/5] w-[95%]"
                    : "aspect-[5/7] w-[75%]"
                } ${!isCard ? "aspect-[4/3] w-[90%]" : ""}`}
              >
                <Image
                  src={product.image}
                  alt={product.title}
                  fill
                  priority
                  className="object-cover object-center"
                  sizes="(max-width: 1024px) 90vw, 500px"
                />
              </div>

              {/* Floating Favorite Button */}
              <div className="absolute top-4 right-4">
                <FavoriteButton productId={product.id} size="lg" />
              </div>
            </div>

            {/* Panel View Tabs (for folded cards) */}
            {card?.format === "folded" && (
              <div className="mt-4 flex items-center gap-2">
                {(["front", "inside", "back"] as const).map((view) => (
                  <button
                    key={view}
                    type="button"
                    onClick={() => setActiveTab(view)}
                    className={`rounded-full px-4 py-1.5 text-xs font-semibold uppercase tracking-wider transition-all ${
                      activeTab === view
                        ? "bg-[#b55233] text-white shadow-xs"
                        : "bg-[#f3eae0] text-[#4b5262] hover:bg-[#ebdcd0]"
                    }`}
                  >
                    {view} View
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Right Column: Specifications & Configuration */}
          <div className="flex flex-col">
            {/* Title & Artist */}
            <div>
              {product.badge && (
                <span className="inline-block rounded-full bg-[#faece0] px-3 py-1 text-xs font-bold uppercase tracking-wider text-[#b55233] mb-2">
                  {product.badge}
                </span>
              )}
              <h1 className="font-heading text-3xl font-bold tracking-tight text-[#1a1f2c] sm:text-4xl">
                {product.title}
              </h1>
              {card && (
                <p className="mt-1 text-sm font-medium text-[#737a88]">
                  Designed by <strong className="text-[#1e232e]">{card.artist}</strong>
                </p>
              )}
              {gift && (
                <p className="mt-1 text-sm font-medium text-[#737a88]">
                  {gift.subtitle}
                </p>
              )}
            </div>

            {/* Rating */}
            {product.rating && (
              <div className="mt-3 flex items-center gap-2 text-xs sm:text-sm">
                <div className="flex text-[#e6a23c]" aria-hidden="true">
                  {"★".repeat(5)}
                </div>
                <span className="font-semibold text-[#1e232e]">{product.rating.toFixed(1)}</span>
                <span className="text-[#888f9e]">({product.reviewsCount} reviews)</span>
              </div>
            )}

            {/* Price block */}
            <div className="mt-5 flex items-baseline gap-3 border-y border-[#ece2d8] py-4">
              <span className="text-3xl font-bold text-[#1e232e]">
                ${unitPrice.toFixed(2)}
              </span>
              {quantity > 1 && (
                <span className="text-sm text-[#737a88]">
                  Total: <strong className="text-[#1e232e]">${totalPrice}</strong> ({quantity} items)
                </span>
              )}
            </div>

            {/* Description */}
            <p className="mt-4 text-sm sm:text-base leading-relaxed text-[#565d6c]">
              {product.description}
            </p>

            {/* CARDS Configuration: Format & Paper */}
            {isCard && (
              <div className="mt-6 space-y-4">
                <div>
                  <label className="text-xs font-bold uppercase tracking-wider text-[#737a88]">
                    Card Format
                  </label>
                  <div className="mt-2 grid grid-cols-3 gap-2">
                    {(["folded", "flat", "postcard"] as const).map((fmt) => (
                      <button
                        key={fmt}
                        type="button"
                        onClick={() => setSelectedFormat(fmt)}
                        className={`rounded-xl border py-2.5 text-center text-xs font-semibold capitalize transition-all ${
                          selectedFormat === fmt
                            ? "border-[#1e232e] bg-[#f5f1c9] text-[#1e232e]"
                            : "border-[#e0d6c9] bg-[#fffaf5] text-[#2c3340] hover:bg-[#f6eee2]"
                        }`}
                      >
                        {fmt}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="text-xs font-bold uppercase tracking-wider text-[#737a88]">
                    Paper Quality
                  </label>
                  <div className="mt-2 grid grid-cols-2 gap-2">
                    {[
                      "300 gsm Cotton Rag",
                      "350 gsm Silk Matte",
                      "100% Recycled Kraft",
                      "Pearl Shimmer Finish",
                    ].map((paper) => (
                      <button
                        key={paper}
                        type="button"
                        onClick={() => setSelectedPaper(paper)}
                        className={`rounded-xl border p-2.5 text-left text-xs font-semibold transition-all ${
                          selectedPaper === paper
                            ? "border-[#1e232e] bg-[#f5f1c9] text-[#1e232e]"
                            : "border-[#e0d6c9] bg-[#fffaf5] text-[#2c3340] hover:bg-[#f6eee2]"
                        }`}
                      >
                        {paper}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* BUSINESS Bulk Tiers */}
            {isBusiness && biz?.tiers && (
              <div className="mt-6">
                <label className="text-xs font-bold uppercase tracking-wider text-[#737a88]">
                  Volume Pricing Tiers
                </label>
                <div className="mt-2 grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {biz.tiers.map((t) => (
                    <button
                      key={t.qty}
                      type="button"
                      onClick={() => setQuantity(t.qty)}
                      className={`flex flex-col items-center rounded-xl border p-2 text-center transition-all ${
                        quantity === t.qty
                          ? "border-[#1e232e] bg-[#f5f1c9]"
                          : "border-[#e0d6c9] bg-[#fffaf5] hover:bg-[#f6eee2]"
                      }`}
                    >
                      <span className="text-xs text-[#737a88]">{t.qty} cards</span>
                      <span className="text-sm font-bold text-[#1e232e]">
                        ${t.unitPrice.toFixed(2)}/ea
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Quantity Selector */}
            <div className="mt-6 flex items-center gap-4">
              <label htmlFor="qty-input" className="text-xs font-bold uppercase tracking-wider text-[#737a88]">
                Quantity:
              </label>
              <div className="flex items-center rounded-full border border-[#d8ccbe] bg-[#fffaf5]">
                <button
                  type="button"
                  onClick={() => setQuantity((q) => Math.max(isBusiness ? (biz?.minQuantity || 10) : 1, q - 1))}
                  className="px-3.5 py-1.5 text-base font-bold text-[#565d6c] hover:text-[#1e232e]"
                  aria-label="Decrease quantity"
                >
                  −
                </button>
                <input
                  id="qty-input"
                  type="number"
                  value={quantity}
                  onChange={(e) => setQuantity(Math.max(1, parseInt(e.target.value) || 1))}
                  className="w-12 text-center text-sm font-bold text-[#1e232e] bg-transparent focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setQuantity((q) => q + 1)}
                  className="px-3.5 py-1.5 text-base font-bold text-[#565d6c] hover:text-[#1e232e]"
                  aria-label="Increase quantity"
                >
                  +
                </button>
              </div>
            </div>

            {/* Primary Action CTAs */}
            <div className="mt-8 flex flex-col sm:flex-row items-center gap-3">
              {isCard && (
                <>
                  <Link
                    href={`/design/classic-flat-5x7?template=${product.slug}`}
                    className="flex-1 w-full text-center rounded-full bg-[#b55233] py-3.5 px-6 text-sm font-bold text-white shadow-xs transition-transform hover:scale-[1.02] active:scale-[0.98]"
                  >
                    Personalize This Card
                  </Link>
                  <button
                    type="button"
                    onClick={handleAction}
                    className="w-full sm:w-auto text-center rounded-full border border-[#b55233] bg-[#fffaf5] text-[#b55233] py-3.5 px-6 text-sm font-bold hover:bg-[#f6ede1] transition-colors"
                  >
                    Add to Cart
                  </button>
                  <Link
                    href="/cards"
                    className="w-full sm:w-auto text-center rounded-full border border-[#1e232e] bg-transparent py-3.5 px-6 text-sm font-bold text-[#1e232e] hover:bg-black/5"
                  >
                    Start from Blank
                  </Link>
                </>
              )}

              {isGift && (
                <button
                  type="button"
                  onClick={handleAction}
                  className="w-full rounded-full bg-[#b55233] py-3.5 px-6 text-sm font-bold text-white shadow-xs transition-transform hover:scale-[1.02] active:scale-[0.98]"
                >
                  {gift?.isPersonalizable ? "Personalize & Add to Cart" : "Add to Cart"}
                </button>
              )}

              {isBusiness && (
                <>
                  <button
                    type="button"
                    onClick={handleAction}
                    className="flex-1 w-full rounded-full bg-[#b55233] py-3.5 px-6 text-sm font-bold text-white shadow-xs transition-transform hover:scale-[1.02] active:scale-[0.98]"
                  >
                    Customize with Company Logo
                  </button>
                  <button
                    type="button"
                    onClick={handleAction}
                    className="w-full sm:w-auto rounded-full border border-[#1e232e] bg-transparent py-3.5 px-6 text-sm font-bold text-[#1e232e] hover:bg-black/5"
                  >
                    Request Sample Pack
                  </button>
                </>
              )}
            </div>

            {/* Feedback notification toast */}
            {addedNotice && (
              <div className="mt-4 flex items-center justify-between rounded-xl bg-[#e8f1ec] px-4 py-3 text-xs sm:text-sm font-semibold text-[#2f5c42] shadow-xs animate-in fade-in">
                <span>✓ Added to cart ({quantity} {quantity === 1 ? "item" : "items"})!</span>
                <Link href="/cart" className="underline font-bold hover:text-[#1b3d2b]">
                  View Cart &amp; Checkout →
                </Link>
              </div>
            )}

            {/* Specifications checklist */}
            <div className="mt-8 border-t border-[#ece2d8] pt-6 space-y-2 text-xs sm:text-sm text-[#5f6674]">
              <div className="flex items-center gap-2">
                <span className="text-[#3a8b57]">✓</span>
                <span>Includes premium matching Euro-flap envelope for every recipient</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-[#3a8b57]">✓</span>
                <span>Printed on certified FSC eco-friendly sustainable paper stocks</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-[#3a8b57]">✓</span>
                <span>We address, stamp, and mail directly to your recipients or deliver to you in bulk</span>
              </div>
            </div>
          </div>
        </div>

        {/* You Might Also Like Section */}
        {relatedProducts.length > 0 && (
          <div className="mt-20 border-t border-[#ece2d8] pt-12">
            <h2 className="font-heading text-2xl font-bold tracking-tight text-[#1a1f2c] sm:text-3xl">
              You Might Also Like
            </h2>
            <div className="mt-6 grid grid-cols-2 md:grid-cols-4 border-t border-l border-[#ece2d8]">
              {relatedProducts.map((p) => (
                <div key={p.id} className="border-r border-b border-[#ece2d8] bg-[#fffcf8]">
                  <ProductCard product={p} />
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
