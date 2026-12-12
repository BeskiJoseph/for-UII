"use client";

import { useState, useRef, useEffect } from "react";
import type { ProductFilterState } from "@/lib/dummy-catalogue";

interface SortDropdownProps {
  value?: ProductFilterState["sortBy"];
  onChange: (value: ProductFilterState["sortBy"]) => void;
}

const SORT_OPTIONS: { id: NonNullable<ProductFilterState["sortBy"]>; label: string }[] = [
  { id: "featured", label: "Featured" },
  { id: "bestseller", label: "Bestsellers" },
  { id: "price-asc", label: "Price: Low to High" },
  { id: "price-desc", label: "Price: High to Low" },
  { id: "rating", label: "Highest Rated" },
  { id: "newest", label: "Newest Arrivals" },
];

export function SortDropdown({ value = "featured", onChange }: SortDropdownProps) {
  const [open, setOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const currentLabel = SORT_OPTIONS.find((opt) => opt.id === value)?.label ?? "Featured";

  return (
    <div ref={dropdownRef} className="relative inline-block text-left text-sm">
      <div className="flex items-center gap-2">
        <span className="text-xs font-medium uppercase tracking-wider text-[#7e8594] hidden sm:inline">
          Sort by:
        </span>
        <button
          type="button"
          onClick={() => setOpen(!open)}
          className="inline-flex items-center gap-2 rounded-full border border-[#e2d7ca] bg-[#fffaf5] px-4 py-1.5 text-xs sm:text-sm font-medium text-[#1e232e] shadow-2xs hover:bg-[#f6ede1] hover:border-[#cfbfad] focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          aria-expanded={open}
          aria-haspopup="listbox"
        >
          <span>{currentLabel}</span>
          <svg
            className={`h-4 w-4 text-[#666f7f] transition-transform duration-200 ${
              open ? "rotate-180" : ""
            }`}
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth="2"
          >
            <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
          </svg>
        </button>
      </div>

      {open && (
        <div className="absolute right-0 z-30 mt-1.5 w-48 rounded-xl border border-[#e6dcce] bg-[#fffaf4] py-1.5 shadow-lg shadow-black/5 focus:outline-none animate-in fade-in zoom-in-95 duration-100">
          <ul role="listbox" aria-label="Sort options">
            {SORT_OPTIONS.map((opt) => {
              const selected = opt.id === value;
              return (
                <li key={opt.id}>
                  <button
                    type="button"
                    onClick={() => {
                      onChange(opt.id);
                      setOpen(false);
                    }}
                    role="option"
                    aria-selected={selected}
                    className={`flex w-full items-center justify-between px-3.5 py-2 text-left text-xs sm:text-sm transition-colors ${
                      selected
                        ? "bg-[#faece0] font-semibold text-[#b55233]"
                        : "text-[#2b303d] hover:bg-[#f3eae0]"
                    }`}
                  >
                    <span>{opt.label}</span>
                    {selected && (
                      <svg className="h-4 w-4 text-[#b55233]" viewBox="0 0 20 20" fill="currentColor">
                        <path
                          fillRule="evenodd"
                          d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z"
                          clipRule="evenodd"
                        />
                      </svg>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
