"use client";

import { Breadcrumbs, type BreadcrumbItem } from "./Breadcrumbs";
import { SortDropdown } from "./SortDropdown";
import type { ProductFilterState } from "@/lib/dummy-catalogue";

interface CategoryHeaderProps {
  breadcrumbs: BreadcrumbItem[];
  title: string;
  description?: string;
  count: number;
  sortBy?: ProductFilterState["sortBy"];
  onSortChange: (value: ProductFilterState["sortBy"]) => void;
  viewMode?: "grid" | "compact";
  onViewModeChange?: (mode: "grid" | "compact") => void;
  onOpenMobileFilters: () => void;
  activeFilterCount: number;
}

export function CategoryHeader({
  breadcrumbs,
  title,
  description,
  count,
  sortBy,
  onSortChange,
  viewMode = "grid",
  onViewModeChange,
  onOpenMobileFilters,
  activeFilterCount,
}: CategoryHeaderProps) {
  return (
    <div className="border-b border-[#ece2d8] pb-5 pt-3 sm:pb-7">
      <Breadcrumbs items={breadcrumbs} />

      <div className="mt-3.5 flex flex-col justify-between gap-4 sm:mt-5 md:flex-row md:items-end">
        <div className="max-w-2xl">
          <h1 className="font-heading text-3xl font-bold tracking-tight text-[#1a1f2c] sm:text-4xl md:text-[2.6rem] leading-tight">
            {title}
          </h1>
          {description && (
            <p className="mt-2 text-sm sm:text-base leading-relaxed text-[#565d6c]">
              {description}
            </p>
          )}
          <p className="mt-2 text-xs sm:text-sm font-medium text-[#7d8492]">
            {count} {count === 1 ? "design" : "designs"} available
          </p>
        </div>

        {/* Toolbar Controls */}
        <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
          {/* Mobile Filter Button */}
          <button
            type="button"
            onClick={onOpenMobileFilters}
            className="flex items-center gap-2 rounded-full border border-[#d8ccbe] bg-[#fffaf5] px-4 py-1.5 text-xs sm:text-sm font-semibold text-[#1e232e] shadow-2xs hover:bg-[#f6ede1] md:hidden"
          >
            <svg
              className="h-4 w-4 text-[#666f7f]"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth="2"
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M3 4a1 1 0 011-1h16a1 1 0 011 1v2.586a1 1 0 01-.293.707l-6.414 6.414a1 1 0 00-.293.707V17l-4 4v-6.586a1 1 0 00-.293-.707L3.293 7.293A1 1 0 013 6.586V4z" />
            </svg>
            <span>Filters</span>
            {activeFilterCount > 0 && (
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#b55233] text-[10px] font-bold text-white">
                {activeFilterCount}
              </span>
            )}
          </button>

          {/* Sort Dropdown */}
          <SortDropdown value={sortBy} onChange={onSortChange} />

          {/* Grid View Toggle */}
          {onViewModeChange && (
            <div className="hidden sm:flex items-center rounded-full border border-[#e2d7ca] bg-[#fffaf5] p-1 shadow-2xs">
              <button
                type="button"
                onClick={() => onViewModeChange("grid")}
                aria-label="4-column grid view"
                className={`rounded-full p-1.5 transition-colors ${
                  viewMode === "grid"
                    ? "bg-[#b55233] text-white"
                    : "text-[#666f7f] hover:text-[#1e232e]"
                }`}
              >
                <svg className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor">
                  <path d="M5 3a2 2 0 00-2 2v2a2 2 0 002 2h2a2 2 0 002-2V5a2 2 0 00-2-2H5zM5 11a2 2 0 00-2 2v2a2 2 0 002 2h2a2 2 0 002-2v-2a2 2 0 00-2-2H5zM11 5a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2V5zM11 13a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2v-2z" />
                </svg>
              </button>
              <button
                type="button"
                onClick={() => onViewModeChange("compact")}
                aria-label="Compact view"
                className={`rounded-full p-1.5 transition-colors ${
                  viewMode === "compact"
                    ? "bg-[#b55233] text-white"
                    : "text-[#666f7f] hover:text-[#1e232e]"
                }`}
              >
                <svg className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor">
                  <path fillRule="evenodd" d="M3 5a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1zm0 5a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1zm0 5a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1z" clipRule="evenodd" />
                </svg>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
