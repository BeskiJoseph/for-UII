"use client";

import { useState } from "react";
import type {
  ProductFilterState,
  CardFormat,
  Orientation,
  PhotoCount,
} from "@/lib/dummy-catalogue";

interface ProductFiltersProps {
  section: "cards" | "gifts" | "business";
  filters: ProductFilterState;
  onChange: (filters: ProductFilterState) => void;
  onReset: () => void;
  className?: string;
}

export function ProductFilters({
  section,
  filters,
  onChange,
  onReset,
  className = "",
}: ProductFiltersProps) {
  // Accordion open/close states
  const [openSections, setOpenSections] = useState<Record<string, boolean>>({
    format: true,
    orientation: true,
    photos: true,
    occasion: true,
    style: false,
    color: false,
    artist: false,
    category: true,
    recipient: true,
    price: true,
    productType: true,
  });

  const toggleSection = (id: string) => {
    setOpenSections((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const hasActiveFilters = Boolean(
    (filters.format && filters.format.length > 0) ||
    (filters.orientation && filters.orientation.length > 0) ||
    (filters.photos && filters.photos.length > 0) ||
    (filters.occasion && filters.occasion.length > 0) ||
    (filters.style && filters.style.length > 0) ||
    (filters.color && filters.color.length > 0) ||
    (filters.artist && filters.artist.length > 0) ||
    (filters.giftCategory && filters.giftCategory.length > 0) ||
    (filters.recipient && filters.recipient.length > 0) ||
    (filters.priceRange && filters.priceRange.length > 0) ||
    (filters.productType && filters.productType.length > 0) ||
    (filters.designStyle && filters.designStyle.length > 0) ||
    filters.inStockOnly ||
    (filters.personalization && filters.personalization.length > 0)
  );

  // Helper toggle array values
  const toggleArrayItem = <T,>(arr: T[] | undefined, item: T): T[] => {
    if (!arr) return [item];
    return arr.includes(item) ? arr.filter((x) => x !== item) : [...arr, item];
  };

  return (
    <aside className={`w-full text-[#1e232e] ${className}`}>
      {/* Header with Clear button */}
      <div className="flex items-center justify-between pb-4 border-b border-[#ece2d8]">
        <h2 className="text-sm font-semibold tracking-wider uppercase text-[#7a8190]">
          Filter By
        </h2>
        {hasActiveFilters && (
          <button
            type="button"
            onClick={onReset}
            className="text-xs font-semibold text-[#b55233] hover:underline"
          >
            Clear all
          </button>
        )}
      </div>

      <div className="divide-y divide-[#ece2d8]">
        {/* ========================================================= */}
        {/* CARDS FILTERS (Exact Postable UI) */}
        {/* ========================================================= */}
        {section === "cards" && (
          <>
            {/* 1. Card Format */}
            <div className="py-4">
              <h3 className="text-base font-bold text-[#111111] mb-3">
                Card format
              </h3>

              <div className="space-y-2.5">
                {[
                  {
                    id: "folded" as CardFormat,
                    label: "Folded",
                    icon: (
                      <svg className="h-7 w-7 text-black shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                        <rect x="5" y="4" width="14" height="16" rx="2" />
                        <line x1="5" y1="9" x2="19" y2="9" />
                        <line x1="8" y1="13" x2="16" y2="13" strokeDasharray="2 2" />
                      </svg>
                    ),
                  },
                  {
                    id: "flat" as CardFormat,
                    label: "Flat",
                    icon: (
                      <svg className="h-7 w-7 text-black shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                        <rect x="4" y="5" width="16" height="14" rx="2" />
                        <path d="M4 7l8 6 8-6" />
                      </svg>
                    ),
                  },
                  {
                    id: "postcard" as CardFormat,
                    label: "Postcard",
                    icon: (
                      <svg className="h-7 w-7 text-black shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                        <rect x="3" y="5" width="18" height="14" rx="2" />
                        <line x1="12" y1="5" x2="12" y2="19" />
                        <rect x="15" y="7" width="4" height="4" />
                        <line x1="14" y1="14" x2="19" y2="14" />
                        <line x1="14" y1="16" x2="18" y2="16" />
                      </svg>
                    ),
                  },
                ].map((fmt) => {
                  const isSelected = filters.format?.includes(fmt.id);
                  return (
                    <button
                      key={fmt.id}
                      type="button"
                      onClick={() =>
                        onChange({
                          ...filters,
                          format: toggleArrayItem(filters.format, fmt.id),
                        })
                      }
                      className={`flex w-full items-center gap-3.5 rounded-2xl px-4 py-3 text-sm transition-all ${
                        isSelected
                          ? "border-2 border-black bg-[#ecf8a8] text-black font-bold shadow-none"
                          : "border border-black/30 bg-white text-black font-semibold hover:border-black"
                      }`}
                    >
                      <span>{fmt.icon}</span>
                      <span className="text-sm">{fmt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 2. Orientation */}
            <div className="py-4">
              <h3 className="text-base font-bold text-[#111111] mb-3">
                Orientation
              </h3>

              <div className="grid grid-cols-2 gap-2.5">
                {[
                  { id: "horizontal" as Orientation, label: "Horizontal" },
                  { id: "vertical" as Orientation, label: "Vertical" },
                ].map((ori) => {
                  const isSelected = filters.orientation?.includes(ori.id);
                  return (
                    <button
                      key={ori.id}
                      type="button"
                      onClick={() =>
                        onChange({
                          ...filters,
                          orientation: toggleArrayItem(filters.orientation, ori.id),
                        })
                      }
                      className={`rounded-xl py-2.5 px-3 text-center text-xs sm:text-sm transition-all ${
                        isSelected
                          ? "border-2 border-black bg-[#ecf8a8] text-black font-bold shadow-none"
                          : "border border-black/30 bg-white text-black font-semibold hover:border-black"
                      }`}
                    >
                      {ori.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 3. Number of Photos */}
            <div className="py-4">
              <h3 className="text-base font-bold text-[#111111] mb-3">
                Number of photos
              </h3>

              <div className="flex items-center justify-between gap-1.5 sm:gap-2">
                {[
                  { id: 0 as PhotoCount, label: "0" },
                  { id: 1 as PhotoCount, label: "1" },
                  { id: 2 as PhotoCount, label: "2" },
                  { id: 3 as PhotoCount, label: "3" },
                  { id: 4 as PhotoCount, label: "4+" },
                ].map((p) => {
                  const isSelected = filters.photos?.includes(p.id);
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() =>
                        onChange({
                          ...filters,
                          photos: toggleArrayItem(filters.photos, p.id),
                        })
                      }
                      className={`flex h-10 w-10 items-center justify-center rounded-full text-xs sm:text-sm transition-all ${
                        isSelected
                          ? "border-2 border-black bg-[#ecf8a8] text-black font-bold shadow-none"
                          : "border border-black/30 bg-white text-black font-semibold hover:border-black"
                      }`}
                    >
                      {p.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 4. Occasion */}
            <div className="py-4">
              <button
                type="button"
                onClick={() => toggleSection("occasion")}
                className="flex w-full items-center justify-between text-left text-sm font-bold text-[#1e232e]"
              >
                <span>Occasion</span>
                <span className="text-xs text-[#8c93a1]">
                  {openSections.occasion ? "−" : "+"}
                </span>
              </button>

              {openSections.occasion && (
                <div className="mt-2.5 max-h-48 overflow-y-auto pr-1 space-y-1.5 text-xs sm:text-sm">
                  {[
                    "Thanksgiving",
                    "Christmas",
                    "Birthday",
                    "Thank You",
                    "Thinking of You",
                    "Wedding",
                    "Baby Shower",
                    "Sympathy",
                    "Diwali",
                    "New Year",
                    "Milestone Birthday",
                  ].map((occ) => {
                    const isChecked = filters.occasion?.includes(occ) ?? false;
                    return (
                      <label
                        key={occ}
                        className="flex cursor-pointer items-center gap-2.5 py-1 text-[#2d3341] hover:text-ink"
                      >
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() =>
                            onChange({
                              ...filters,
                              occasion: toggleArrayItem(filters.occasion, occ),
                            })
                          }
                          className="h-4 w-4 rounded border-[#cbbfb0] text-[#b55233] focus:ring-[#b55233]"
                        />
                        <span>{occ}</span>
                      </label>
                    );
                  })}
                </div>
              )}
            </div>

            {/* 5. Style */}
            <div className="py-4">
              <button
                type="button"
                onClick={() => toggleSection("style")}
                className="flex w-full items-center justify-between text-left text-sm font-bold text-[#1e232e]"
              >
                <span>Design style</span>
                <span className="text-xs text-[#8c93a1]">
                  {openSections.style ? "−" : "+"}
                </span>
              </button>

              {openSections.style && (
                <div className="mt-2.5 space-y-1.5 text-xs sm:text-sm">
                  {[
                    "Illustrated",
                    "Typographic",
                    "Botanical",
                    "Folk Art",
                    "Minimalist",
                    "Modern",
                    "Foil Pressed",
                    "Humorous",
                  ].map((sty) => {
                    const isChecked = filters.style?.includes(sty) ?? false;
                    return (
                      <label
                        key={sty}
                        className="flex cursor-pointer items-center gap-2.5 py-1 text-[#2d3341] hover:text-ink"
                      >
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() =>
                            onChange({
                              ...filters,
                              style: toggleArrayItem(filters.style, sty),
                            })
                          }
                          className="h-4 w-4 rounded border-[#cbbfb0] text-[#b55233] focus:ring-[#b55233]"
                        />
                        <span>{sty}</span>
                      </label>
                    );
                  })}
                </div>
              )}
            </div>

            {/* 6. Color */}
            <div className="py-4">
              <button
                type="button"
                onClick={() => toggleSection("color")}
                className="flex w-full items-center justify-between text-left text-sm font-bold text-[#1e232e]"
              >
                <span>Color palette</span>
                <span className="text-xs text-[#8c93a1]">
                  {openSections.color ? "−" : "+"}
                </span>
              </button>

              {openSections.color && (
                <div className="mt-2.5 flex flex-wrap gap-2">
                  {[
                    { label: "Warm Ivory", hex: "#FBF7EE" },
                    { label: "Terracotta", hex: "#C2593F" },
                    { label: "Mustard", hex: "#E5B942" },
                    { label: "Sage Green", hex: "#8F9E6C" },
                    { label: "Navy", hex: "#152238" },
                    { label: "Blush", hex: "#F5CBA7" },
                    { label: "Plum", hex: "#4A154B" },
                  ].map((col) => {
                    const isSelected = filters.color?.includes(col.label);
                    return (
                      <button
                        key={col.label}
                        type="button"
                        onClick={() =>
                          onChange({
                            ...filters,
                            color: toggleArrayItem(filters.color, col.label),
                          })
                        }
                        title={col.label}
                        className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-all ${
                          isSelected
                            ? "border-[#1e232e] bg-[#f5f1c9] text-[#1e232e] font-semibold"
                            : "border-[#e0d6c9] bg-[#fffaf5] text-[#2c3340] hover:bg-[#f6eee2]"
                        }`}
                      >
                        <span
                          className="h-3 w-3 rounded-full border border-black/10"
                          style={{ backgroundColor: col.hex }}
                        />
                        <span>{col.label}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* 7. Artist */}
            <div className="py-4">
              <button
                type="button"
                onClick={() => toggleSection("artist")}
                className="flex w-full items-center justify-between text-left text-sm font-bold text-[#1e232e]"
              >
                <span>Artist</span>
                <span className="text-xs text-[#8c93a1]">
                  {openSections.artist ? "−" : "+"}
                </span>
              </button>

              {openSections.artist && (
                <div className="mt-2.5 space-y-1.5 text-xs sm:text-sm">
                  {[
                    "Ellen Schlegelmilch",
                    "Caitlin Keegan",
                    "The London Studio",
                    "Paper Raven Co.",
                    "Fox & Velvet",
                    "Studio Nocturne",
                    "Belle Lettering",
                  ].map((artist) => {
                    const isChecked = filters.artist?.includes(artist) ?? false;
                    return (
                      <label
                        key={artist}
                        className="flex cursor-pointer items-center gap-2.5 py-1 text-[#2d3341] hover:text-ink"
                      >
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() =>
                            onChange({
                              ...filters,
                              artist: toggleArrayItem(filters.artist, artist),
                            })
                          }
                          className="h-4 w-4 rounded border-[#cbbfb0] text-[#b55233] focus:ring-[#b55233]"
                        />
                        <span>{artist}</span>
                      </label>
                    );
                  })}
                </div>
              )}
            </div>
          </>
        )}

        {/* ========================================================= */}
        {/* GIFTS FILTERS */}
        {/* ========================================================= */}
        {section === "gifts" && (
          <>
            {/* Recipient */}
            <div className="py-4">
              <button
                type="button"
                onClick={() => toggleSection("recipient")}
                className="flex w-full items-center justify-between text-left text-sm font-bold text-[#1e232e]"
              >
                <span>Recipient</span>
                <span className="text-xs text-[#8c93a1]">
                  {openSections.recipient ? "−" : "+"}
                </span>
              </button>

              {openSections.recipient && (
                <div className="mt-2.5 space-y-1.5 text-xs sm:text-sm">
                  {[
                    { id: "her", label: "For Her" },
                    { id: "him", label: "For Him" },
                    { id: "couples", label: "For Couples" },
                    { id: "kids", label: "For Kids" },
                    { id: "team", label: "For Coworkers & Team" },
                  ].map((r) => {
                    const isChecked = filters.recipient?.includes(r.id) ?? false;
                    return (
                      <label
                        key={r.id}
                        className="flex cursor-pointer items-center gap-2.5 py-1 text-[#2d3341] hover:text-ink"
                      >
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() =>
                            onChange({
                              ...filters,
                              recipient: toggleArrayItem(filters.recipient, r.id),
                            })
                          }
                          className="h-4 w-4 rounded border-[#cbbfb0] text-[#b55233] focus:ring-[#b55233]"
                        />
                        <span>{r.label}</span>
                      </label>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Gift Category */}
            <div className="py-4">
              <button
                type="button"
                onClick={() => toggleSection("category")}
                className="flex w-full items-center justify-between text-left text-sm font-bold text-[#1e232e]"
              >
                <span>Gift category</span>
                <span className="text-xs text-[#8c93a1]">
                  {openSections.category ? "−" : "+"}
                </span>
              </button>

              {openSections.category && (
                <div className="mt-2.5 space-y-1.5 text-xs sm:text-sm">
                  {[
                    { id: "stationery", label: "Artisan Stationery Sets" },
                    { id: "keepsakes", label: "Keepsake Frames & Games" },
                    { id: "gift-sets", label: "Curated Care Boxes" },
                    { id: "living", label: "Mugs & Living" },
                  ].map((cat) => {
                    const isChecked = filters.giftCategory?.includes(cat.id) ?? false;
                    return (
                      <label
                        key={cat.id}
                        className="flex cursor-pointer items-center gap-2.5 py-1 text-[#2d3341] hover:text-ink"
                      >
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() =>
                            onChange({
                              ...filters,
                              giftCategory: toggleArrayItem(filters.giftCategory, cat.id),
                            })
                          }
                          className="h-4 w-4 rounded border-[#cbbfb0] text-[#b55233] focus:ring-[#b55233]"
                        />
                        <span>{cat.label}</span>
                      </label>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Price Range */}
            <div className="py-4">
              <button
                type="button"
                onClick={() => toggleSection("price")}
                className="flex w-full items-center justify-between text-left text-sm font-bold text-[#1e232e]"
              >
                <span>Price range</span>
                <span className="text-xs text-[#8c93a1]">
                  {openSections.price ? "−" : "+"}
                </span>
              </button>

              {openSections.price && (
                <div className="mt-2.5 space-y-1.5 text-xs sm:text-sm">
                  {[
                    { id: "under-25" as const, label: "Under $25" },
                    { id: "25-50" as const, label: "$25 to $50" },
                    { id: "50-100" as const, label: "$50 to $100" },
                  ].map((p) => {
                    const isChecked = filters.priceRange?.includes(p.id) ?? false;
                    return (
                      <label
                        key={p.id}
                        className="flex cursor-pointer items-center gap-2.5 py-1 text-[#2d3341] hover:text-ink"
                      >
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() =>
                            onChange({
                              ...filters,
                              priceRange: toggleArrayItem(filters.priceRange, p.id),
                            })
                          }
                          className="h-4 w-4 rounded border-[#cbbfb0] text-[#b55233] focus:ring-[#b55233]"
                        />
                        <span>{p.label}</span>
                      </label>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Personalization & In Stock */}
            <div className="py-4 space-y-3">
              <label className="flex cursor-pointer items-center gap-2.5 text-xs sm:text-sm text-[#2d3341]">
                <input
                  type="checkbox"
                  checked={filters.personalization?.includes("yes") ?? false}
                  onChange={(e) =>
                    onChange({
                      ...filters,
                      personalization: e.target.checked ? ["yes"] : [],
                    })
                  }
                  className="h-4 w-4 rounded border-[#cbbfb0] text-[#b55233] focus:ring-[#b55233]"
                />
                <span className="font-medium">Personalizable Only</span>
              </label>

              <label className="flex cursor-pointer items-center gap-2.5 text-xs sm:text-sm text-[#2d3341]">
                <input
                  type="checkbox"
                  checked={filters.inStockOnly ?? false}
                  onChange={(e) =>
                    onChange({
                      ...filters,
                      inStockOnly: e.target.checked,
                    })
                  }
                  className="h-4 w-4 rounded border-[#cbbfb0] text-[#b55233] focus:ring-[#b55233]"
                />
                <span className="font-medium">In Stock Only</span>
              </label>
            </div>
          </>
        )}

        {/* ========================================================= */}
        {/* BUSINESS FILTERS */}
        {/* ========================================================= */}
        {section === "business" && (
          <>
            {/* Product Type */}
            <div className="py-4">
              <button
                type="button"
                onClick={() => toggleSection("productType")}
                className="flex w-full items-center justify-between text-left text-sm font-bold text-[#1e232e]"
              >
                <span>Product type</span>
                <span className="text-xs text-[#8c93a1]">
                  {openSections.productType ? "−" : "+"}
                </span>
              </button>

              {openSections.productType && (
                <div className="mt-2.5 space-y-1.5 text-xs sm:text-sm">
                  {[
                    { id: "business-cards", label: "Custom Business Cards" },
                    { id: "greeting-cards", label: "Corporate Greeting Cards" },
                    { id: "invitations", label: "Executive Event Invites" },
                  ].map((pt) => {
                    const isChecked = filters.productType?.includes(pt.id) ?? false;
                    return (
                      <label
                        key={pt.id}
                        className="flex cursor-pointer items-center gap-2.5 py-1 text-[#2d3341] hover:text-ink"
                      >
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() =>
                            onChange({
                              ...filters,
                              productType: toggleArrayItem(filters.productType, pt.id),
                            })
                          }
                          className="h-4 w-4 rounded border-[#cbbfb0] text-[#b55233] focus:ring-[#b55233]"
                        />
                        <span>{pt.label}</span>
                      </label>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Business Occasion */}
            <div className="py-4">
              <button
                type="button"
                onClick={() => toggleSection("occasion")}
                className="flex w-full items-center justify-between text-left text-sm font-bold text-[#1e232e]"
              >
                <span>Business occasion</span>
                <span className="text-xs text-[#8c93a1]">
                  {openSections.occasion ? "−" : "+"}
                </span>
              </button>

              {openSections.occasion && (
                <div className="mt-2.5 space-y-1.5 text-xs sm:text-sm">
                  {[
                    "Employee Milestones",
                    "Client Appreciation",
                    "Holidays",
                    "Networking",
                    "Corporate Events",
                    "Work Anniversary",
                  ].map((occ) => {
                    const isChecked = filters.occasion?.includes(occ) ?? false;
                    return (
                      <label
                        key={occ}
                        className="flex cursor-pointer items-center gap-2.5 py-1 text-[#2d3341] hover:text-ink"
                      >
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() =>
                            onChange({
                              ...filters,
                              occasion: toggleArrayItem(filters.occasion, occ),
                            })
                          }
                          className="h-4 w-4 rounded border-[#cbbfb0] text-[#b55233] focus:ring-[#b55233]"
                        />
                        <span>{occ}</span>
                      </label>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Design Style */}
            <div className="py-4">
              <button
                type="button"
                onClick={() => toggleSection("style")}
                className="flex w-full items-center justify-between text-left text-sm font-bold text-[#1e232e]"
              >
                <span>Finishing & style</span>
                <span className="text-xs text-[#8c93a1]">
                  {openSections.style ? "−" : "+"}
                </span>
              </button>

              {openSections.style && (
                <div className="mt-2.5 space-y-1.5 text-xs sm:text-sm">
                  {[
                    "Foil Pressed",
                    "Letterpress",
                    "Modern Minimalist",
                    "Classic Corporate",
                    "Handwritten Font",
                  ].map((sty) => {
                    const isChecked = filters.designStyle?.includes(sty) ?? false;
                    return (
                      <label
                        key={sty}
                        className="flex cursor-pointer items-center gap-2.5 py-1 text-[#2d3341] hover:text-ink"
                      >
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() =>
                            onChange({
                              ...filters,
                              designStyle: toggleArrayItem(filters.designStyle, sty),
                            })
                          }
                          className="h-4 w-4 rounded border-[#cbbfb0] text-[#b55233] focus:ring-[#b55233]"
                        />
                        <span>{sty}</span>
                      </label>
                    );
                  })}
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </aside>
  );
}
