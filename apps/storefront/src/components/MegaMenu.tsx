"use client";

import React, { useEffect } from "react";
import Link from "next/link";
import { type MegaMenuData } from "@/lib/navigation-data";

type Props = {
  data: MegaMenuData;
  isOpen: boolean;
  onClose: () => void;
  onMouseEnter?: () => void;
  onMouseLeave?: () => void;
};

function MenuIcon({ name }: { name?: string }) {
  switch (name) {
    case "pen":
      return (
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="shrink-0 text-muted">
          <path d="M12 20h9" />
          <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z" />
        </svg>
      );
    case "image":
      return (
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="shrink-0 text-muted">
          <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
          <circle cx="8.5" cy="8.5" r="1.5" />
          <polyline points="21 15 16 10 5 21" />
        </svg>
      );
    case "layers":
      return (
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="shrink-0 text-muted">
          <polygon points="12 2 2 7 12 12 22 7 12 2" />
          <polyline points="2 17 12 22 22 17" />
          <polyline points="2 12 12 17 22 12" />
        </svg>
      );
    case "sparkles":
    case "sparkle":
      return (
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="shrink-0 text-muted">
          <path d="m12 3-1.9 5.8a2 2 0 0 1-1.3 1.3L3 12l5.8 1.9a2 2 0 0 1 1.3 1.3L12 21l1.9-5.8a2 2 0 0 1 1.3-1.3L21 12l-5.8-1.9a2 2 0 0 1-1.3-1.3L12 3z" />
        </svg>
      );
    case "star":
      return (
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="shrink-0 text-muted">
          <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
        </svg>
      );
    case "gift":
      return (
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="shrink-0 text-muted">
          <polyline points="20 12 20 22 4 22 4 12" />
          <rect x="2" y="7" width="20" height="5" />
          <line x1="12" y1="22" x2="12" y2="7" />
          <path d="M12 7H7.5a2.5 2.5 0 0 1 0-5C11 2 12 7 12 7z" />
          <path d="M12 7h4.5a2.5 2.5 0 0 0 0-5C13 2 12 7 12 7z" />
        </svg>
      );
    case "users":
      return (
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="shrink-0 text-muted">
          <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
          <circle cx="9" cy="7" r="4" />
          <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
          <path d="M16 3.13a4 4 0 0 1 0 7.75" />
        </svg>
      );
    case "book":
      return (
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="shrink-0 text-muted">
          <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
          <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />
        </svg>
      );
    default:
      return null;
  }
}

export function MegaMenu({ data, isOpen, onClose, onMouseEnter, onMouseLeave }: Props) {
  // Listen for Escape key to close menu
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        onClose();
      }
    }
    if (isOpen) {
      window.addEventListener("keydown", handleKeyDown);
    }
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="absolute left-0 right-0 top-full z-50 pt-2"
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
    >
      <div
        className="mx-auto w-[94vw] max-w-[1260px] overflow-hidden rounded-3xl border border-[#e8dfd5] bg-white shadow-[0_24px_64px_-16px_rgba(35,28,20,0.16)] transition-all animate-in fade-in slide-in-from-top-2 duration-150"
        role="dialog"
        aria-modal="false"
      >
        <div className="flex flex-col lg:flex-row">
          {/* Left Sidebar */}
          <aside className="w-full shrink-0 border-b border-[#ece2d8] bg-[#fbf5ee] p-6 lg:w-64 lg:border-b-0 lg:border-r lg:p-7">
            {/* Tools */}
            <div>
              <h3 className="font-heading text-lg font-bold tracking-tight text-ink">
                {data.sidebar.tools.title}
              </h3>
              <ul className="mt-3.5 space-y-2">
                {data.sidebar.tools.items.map((item) => (
                  <li key={item.label}>
                    <Link
                      href={item.href}
                      onClick={onClose}
                      className="group flex items-center gap-3 text-[0.935rem] font-medium text-[#2d323f] transition-colors hover:text-primary"
                    >
                      <span className="transition-transform group-hover:scale-110">
                        <MenuIcon name={item.icon} />
                      </span>
                      <span>{item.label}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>

            <div className="my-5 border-t border-[#e8ded3]" />

            {/* Featured */}
            <div>
              <h3 className="font-heading text-lg font-bold tracking-tight text-ink">
                {data.sidebar.featured.title}
              </h3>
              <ul className="mt-3.5 space-y-2">
                {data.sidebar.featured.items.map((item) => (
                  <li key={item.label}>
                    <Link
                      href={item.href}
                      onClick={onClose}
                      className="group flex items-center gap-3 text-[0.935rem] font-medium text-[#2d323f] transition-colors hover:text-primary"
                    >
                      <span className="transition-transform group-hover:scale-110">
                        <MenuIcon name={item.icon} />
                      </span>
                      <span>{item.label}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          </aside>

          {/* Right Categories Columns */}
          <div className="flex-1 bg-white p-6 lg:p-8">
            <div
              className="grid gap-6 sm:grid-cols-2 md:grid-cols-3 lg:gap-8"
              style={{
                gridTemplateColumns: `repeat(${Math.min(data.columns.length, 5)}, minmax(0, 1fr))`,
              }}
            >
              {data.columns.map((column, colIdx) => (
                <div key={colIdx} className="space-y-6">
                  {column.map((section) => (
                    <div key={section.title}>
                      <h4 className="font-heading text-lg font-bold tracking-tight text-ink">
                        {section.title}
                      </h4>
                      <ul className="mt-2.5 space-y-1.5">
                        {section.items.map((item) => (
                          <li key={item.label}>
                            <Link
                              href={item.href}
                              onClick={onClose}
                              className="block text-[0.89rem] leading-snug text-[#3a3f4d] transition-colors hover:text-primary"
                            >
                              {item.label}
                            </Link>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
