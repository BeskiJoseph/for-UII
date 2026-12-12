"use client";

import { useState, useMemo, useEffect } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { CategoryHeader } from "./CategoryHeader";
import { ProductFilters } from "./ProductFilters";
import { ProductGrid } from "./ProductGrid";
import {
  filterCards,
  filterGifts,
  filterBusiness,
  sortProducts,
  CATEGORY_METADATA,
  DUMMY_CARDS,
  DUMMY_GIFTS,
  DUMMY_BUSINESS,
  type ProductFilterState,
  type CardFormat,
  type Orientation,
  type PhotoCount,
  type AnyProduct,
} from "@/lib/dummy-catalogue";
import type { BreadcrumbItem } from "./Breadcrumbs";

interface ProductListingPageProps {
  section: "cards" | "gifts" | "business";
  categorySlug?: string;
  subcategorySlug?: string;
  initialTitle?: string;
  initialDescription?: string;
}

export function ProductListingPage({
  section,
  categorySlug,
  subcategorySlug,
  initialTitle,
  initialDescription,
}: ProductListingPageProps) {
  const searchParams = useSearchParams();
  const router = useRouter();

  // Mobile drawer state
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [viewMode, setViewMode] = useState<"grid" | "compact">("grid");

  // Read initial filters from search params
  const [filters, setFilters] = useState<ProductFilterState>(() => {
    const rawFormat = searchParams.get("filters") || searchParams.get("format");
    const rawOccasion = searchParams.get("occasion");
    const rawSearch = searchParams.get("search");
    const rawSort = searchParams.get("sort") as ProductFilterState["sortBy"];

    return {
      format: rawFormat ? (rawFormat.split(",") as CardFormat[]) : undefined,
      occasion: rawOccasion ? rawOccasion.split(",") : undefined,
      search: rawSearch || undefined,
      sortBy: rawSort || "featured",
    };
  });

  // Keep state updated if URL search query changes
  useEffect(() => {
    const query = searchParams.get("search");
    if (query !== null) {
      setFilters((prev) => ({ ...prev, search: query }));
    }
  }, [searchParams]);

  // Compute category meta & breadcrumbs
  const metaKey = subcategorySlug
    ? `${section}/${categorySlug}/${subcategorySlug}`
    : categorySlug
    ? `${section}/${categorySlug}`
    : section;

  const categoryMeta = CATEGORY_METADATA[metaKey] || {
    title: initialTitle || (subcategorySlug ? subcategorySlug.replace(/-/g, " ") : categorySlug ? categorySlug.replace(/-/g, " ") : `${section.charAt(0).toUpperCase() + section.slice(1)}`),
    description: initialDescription || `Explore our curated selection of ${section}.`,
    section,
    slug: subcategorySlug || categorySlug || section,
  };

  const breadcrumbs = useMemo((): BreadcrumbItem[] => {
    const items: BreadcrumbItem[] = [
      {
        label: section.charAt(0).toUpperCase() + section.slice(1),
        href: `/${section}`,
      },
    ];

    if (categorySlug && categorySlug !== "all") {
      const parentLabel = categorySlug
        .split("-")
        .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
        .join(" ");
      items.push({
        label: parentLabel,
        href: `/${section}/${categorySlug}`,
      });
    }

    if (subcategorySlug && subcategorySlug !== "all") {
      const subLabel = subcategorySlug
        .split("-")
        .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
        .join(" ");
      items.push({
        label: subLabel,
      });
    }

    return items;
  }, [section, categorySlug, subcategorySlug]);

  // Compute filtered & sorted products
  const products = useMemo((): AnyProduct[] => {
    let result: AnyProduct[] = [];

    if (section === "cards") {
      result = filterCards(DUMMY_CARDS, categorySlug, subcategorySlug, filters);
    } else if (section === "gifts") {
      result = filterGifts(DUMMY_GIFTS, categorySlug, subcategorySlug, filters);
    } else {
      result = filterBusiness(DUMMY_BUSINESS, categorySlug, subcategorySlug, filters);
    }

    return sortProducts(result, filters.sortBy);
  }, [section, categorySlug, subcategorySlug, filters]);

  // Active filter count for badge
  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (filters.format?.length) count += filters.format.length;
    if (filters.orientation?.length) count += filters.orientation.length;
    if (filters.photos?.length) count += filters.photos.length;
    if (filters.occasion?.length) count += filters.occasion.length;
    if (filters.style?.length) count += filters.style.length;
    if (filters.color?.length) count += filters.color.length;
    if (filters.artist?.length) count += filters.artist.length;
    if (filters.giftCategory?.length) count += filters.giftCategory.length;
    if (filters.recipient?.length) count += filters.recipient.length;
    if (filters.priceRange?.length) count += filters.priceRange.length;
    if (filters.productType?.length) count += filters.productType.length;
    if (filters.designStyle?.length) count += filters.designStyle.length;
    if (filters.inStockOnly) count += 1;
    if (filters.personalization?.length) count += 1;
    return count;
  }, [filters]);

  const handleResetFilters = () => {
    setFilters({ sortBy: "featured" });
  };

  return (
    <div className="min-h-screen bg-[#fbf5ee] text-[#1e232e]">
      <div className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
        {/* Category Header */}
        <CategoryHeader
          breadcrumbs={breadcrumbs}
          title={categoryMeta.title}
          description={categoryMeta.description}
          count={products.length}
          sortBy={filters.sortBy}
          onSortChange={(sortBy) => setFilters((prev) => ({ ...prev, sortBy }))}
          viewMode={viewMode}
          onViewModeChange={setViewMode}
          onOpenMobileFilters={() => setMobileFiltersOpen(true)}
          activeFilterCount={activeFilterCount}
        />

        {/* Search Bar / Active Search Banner */}
        {filters.search && (
          <div className="mt-4 flex items-center justify-between rounded-xl bg-[#faece0] px-4 py-2.5 text-xs sm:text-sm text-[#8c3e24]">
            <span>
              Showing results matching &ldquo;<strong>{filters.search}</strong>&rdquo;
            </span>
            <button
              type="button"
              onClick={() => setFilters((prev) => ({ ...prev, search: undefined }))}
              className="font-semibold underline hover:text-[#5e2513]"
            >
              Clear search
            </button>
          </div>
        )}

        {/* Main Content Layout: Sidebar + Product Grid (Seamless Postable Layout) */}
        <div className="mt-6 flex flex-col md:flex-row md:items-start border-t border-[#ece2d8]">
          {/* Desktop Left Filter Sidebar */}
          <div className="hidden md:block w-64 lg:w-72 shrink-0 border-r border-[#ece2d8] pr-6 pt-5 pb-12 sticky top-20 self-start max-h-[calc(100vh-5rem)] overflow-y-auto">
            <ProductFilters
              section={section}
              filters={filters}
              onChange={setFilters}
              onReset={handleResetFilters}
            />
          </div>

          {/* Product Grid Gallery (fills remaining space) */}
          <div className="flex-1 min-w-0">
            <ProductGrid
              products={products}
              section={section}
              showBlankCardPrompt={section === "cards" && !filters.search}
              viewMode={viewMode}
              onResetFilters={handleResetFilters}
            />
          </div>
        </div>
      </div>

      {/* Mobile Filters Slide-over Modal */}
      {mobileFiltersOpen && (
        <div className="fixed inset-0 z-50 flex md:hidden" role="dialog" aria-modal="true">
          {/* Backdrop */}
          <div
            className="fixed inset-0 bg-black/40 backdrop-blur-xs transition-opacity"
            onClick={() => setMobileFiltersOpen(false)}
          />

          {/* Drawer Sheet */}
          <div className="relative ml-auto flex h-full w-full max-w-xs flex-col bg-[#fbf5ee] p-6 shadow-2xl overflow-y-auto">
            <div className="flex items-center justify-between pb-4 border-b border-[#ece2d8]">
              <h2 className="text-lg font-bold text-[#1e232e]">Filters</h2>
              <button
                type="button"
                onClick={() => setMobileFiltersOpen(false)}
                className="rounded-full p-2 text-[#646c7c] hover:bg-[#ebdcd0]"
                aria-label="Close filters"
              >
                <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <div className="mt-4 flex-1">
              <ProductFilters
                section={section}
                filters={filters}
                onChange={setFilters}
                onReset={handleResetFilters}
              />
            </div>

            <div className="sticky bottom-0 pt-4 bg-[#fbf5ee] border-t border-[#ece2d8]">
              <button
                type="button"
                onClick={() => setMobileFiltersOpen(false)}
                className="w-full rounded-full bg-[#b55233] py-3 text-sm font-bold text-white shadow-xs"
              >
                Apply Filters ({products.length} Results)
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
