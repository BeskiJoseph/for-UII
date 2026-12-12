"use client";

import { useState, useRef, useEffect, useCallback, useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { brand } from "@magicalmails/configuration";
import { useSession } from "@/lib/session";
import { MegaMenu } from "./MegaMenu";
import {
  CARDS_MEGA_MENU,
  GIFTS_MEGA_MENU,
  BUSINESS_MEGA_MENU,
  type MegaMenuData,
} from "@/lib/navigation-data";
import {
  useLocalCart,
  getLocalFavorites,
  getRecentSearches,
  addRecentSearch,
  getLocalUser,
} from "@/lib/demo-store";
import { getAllProducts } from "@/lib/dummy-catalogue";

export function Header() {
  const { user: sessionUser, logout } = useSession();
  const { totalCount: localCartCount } = useLocalCart();
  const router = useRouter();

  const [activeMenu, setActiveMenu] = useState<"cards" | "gifts" | "business" | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchFocused, setSearchFocused] = useState(false);
  const [userDropdownOpen, setUserDropdownOpen] = useState(false);
  const [favoritesCount, setFavoritesCount] = useState(0);

  const headerRef = useRef<HTMLElement>(null);
  const searchBoxRef = useRef<HTMLDivElement>(null);
  const closeTimerRef = useRef<NodeJS.Timeout | null>(null);

  // Sync favorites count
  useEffect(() => {
    setFavoritesCount(getLocalFavorites().length);
    const updateFavs = () => setFavoritesCount(getLocalFavorites().length);
    window.addEventListener("favorites-updated", updateFavs);
    window.addEventListener("storage", updateFavs);
    return () => {
      window.removeEventListener("favorites-updated", updateFavs);
      window.removeEventListener("storage", updateFavs);
    };
  }, []);

  const cancelClose = useCallback(() => {
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }, []);

  const openMenu = useCallback((menu: "cards" | "gifts" | "business") => {
    cancelClose();
    setActiveMenu(menu);
  }, [cancelClose]);

  const scheduleClose = useCallback(() => {
    cancelClose();
    closeTimerRef.current = setTimeout(() => {
      setActiveMenu(null);
    }, 220);
  }, [cancelClose]);

  const closeImmediately = useCallback(() => {
    cancelClose();
    setActiveMenu(null);
    setUserDropdownOpen(false);
    setSearchFocused(false);
  }, [cancelClose]);

  // Click outside to close menus and search dropdown
  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (headerRef.current && !headerRef.current.contains(e.target as Node)) {
        closeImmediately();
      }
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target as Node)) {
        setSearchFocused(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      cancelClose();
    };
  }, [closeImmediately, cancelClose]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchQuery.trim()) {
      addRecentSearch(searchQuery.trim());
      closeImmediately();
      router.push(`/search?q=${encodeURIComponent(searchQuery.trim())}`);
    }
  };

  const handleSuggestionClick = (query: string) => {
    addRecentSearch(query);
    setSearchQuery(query);
    closeImmediately();
    router.push(`/search?q=${encodeURIComponent(query)}`);
  };

  const allProducts = useMemo(() => getAllProducts(), []);
  const matchingProducts = useMemo(() => {
    if (!searchQuery.trim()) return [];
    const q = searchQuery.toLowerCase().trim();
    return allProducts
      .filter((p) => p.title.toLowerCase().includes(q) || p.description.toLowerCase().includes(q))
      .slice(0, 3);
  }, [searchQuery, allProducts]);

  const recentSearches = useMemo(() => {
    if (typeof window === "undefined") return [];
    return getRecentSearches();
  }, [searchFocused]);

  const getActiveMenuData = (): MegaMenuData | null => {
    if (activeMenu === "cards") return CARDS_MEGA_MENU;
    if (activeMenu === "gifts") return GIFTS_MEGA_MENU;
    if (activeMenu === "business") return BUSINESS_MEGA_MENU;
    return null;
  };

  // User display name
  const localUser = typeof window !== "undefined" ? getLocalUser() : null;
  const currentUser = sessionUser || localUser;

  return (
    <header
      ref={headerRef}
      className="sticky top-0 z-40 border-b border-[#ece2d8] bg-[#fbf5ee]/95 backdrop-blur-md transition-colors"
      onMouseLeave={scheduleClose}
    >
      <div className="mx-auto flex max-w-[1340px] items-center justify-between gap-3 px-4 py-3 sm:px-6 sm:py-3.5">
        {/* Logo */}
        <Link
          href="/"
          onClick={closeImmediately}
          className="group flex items-center gap-2.5 rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          aria-label={`${brand.name} home`}
        >
          <div className="relative flex h-8 w-8 items-center justify-center overflow-hidden rounded-[7px] bg-[#b55233] shadow-xs">
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              className="text-white"
              aria-hidden="true"
            >
              <path
                d="M4 6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6z"
                fill="currentColor"
                fillOpacity="0.1"
              />
              <path
                d="M4 7l8 6 8-6"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path
                d="M12 13l-4 4m8 0l-4-4"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </div>
          <span className="font-heading text-xl font-bold tracking-tight text-[#1e232e] sm:text-[1.4rem]">
            {brand.name}
          </span>
        </Link>

        {/* Center Desktop Navigation */}
        <nav aria-label="Main" className="hidden items-center gap-1.5 md:flex lg:gap-2">
          <Link
            href="/cards/holidays"
            onClick={closeImmediately}
            onMouseEnter={scheduleClose}
            className="rounded-full px-4 py-1.5 text-[0.95rem] font-medium text-[#2b303d] transition-colors hover:text-ink hover:bg-[#f3eae0]"
          >
            Holiday
          </Link>

          {/* Cards with Mega Menu */}
          <div
            className="relative py-1"
            onMouseEnter={() => openMenu("cards")}
          >
            <Link
              href="/cards"
              onClick={closeImmediately}
              className={`rounded-full px-4 py-1.5 text-[0.95rem] font-medium transition-all ${
                activeMenu === "cards"
                  ? "bg-[#f4e5dc] text-ink shadow-xs"
                  : "text-[#2b303d] hover:bg-[#f3eae0] hover:text-ink"
              }`}
              aria-expanded={activeMenu === "cards"}
              aria-haspopup="dialog"
            >
              Cards
            </Link>
          </div>

          {/* Gifts with Mega Menu */}
          <div
            className="relative py-1"
            onMouseEnter={() => openMenu("gifts")}
          >
            <Link
              href="/gifts"
              onClick={closeImmediately}
              className={`rounded-full px-4 py-1.5 text-[0.95rem] font-medium transition-all ${
                activeMenu === "gifts"
                  ? "bg-[#f4e5dc] text-ink shadow-xs"
                  : "text-[#2b303d] hover:bg-[#f3eae0] hover:text-ink"
              }`}
              aria-expanded={activeMenu === "gifts"}
              aria-haspopup="dialog"
            >
              Gifts
            </Link>
          </div>

          {/* Business with Mega Menu */}
          <div
            className="relative py-1"
            onMouseEnter={() => openMenu("business")}
          >
            <Link
              href="/business"
              onClick={closeImmediately}
              className={`rounded-full px-4 py-1.5 text-[0.95rem] font-medium transition-all ${
                activeMenu === "business"
                  ? "bg-[#f4e5dc] text-ink shadow-xs"
                  : "text-[#2b303d] hover:bg-[#f3eae0] hover:text-ink"
              }`}
              aria-expanded={activeMenu === "business"}
              aria-haspopup="dialog"
            >
              Business
            </Link>
          </div>
        </nav>

        {/* Right Section: Search + Favorites + Cart + Profile */}
        <div className="flex items-center gap-2 sm:gap-3">
          {/* Search bar with instant autocomplete */}
          <div ref={searchBoxRef} className="relative hidden sm:block md:w-60 lg:w-72 xl:w-80">
            <form onSubmit={handleSearchSubmit} className="relative flex items-center">
              <span className="pointer-events-none absolute left-3.5 text-[#6c7280]">
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <circle cx="11" cy="11" r="8" />
                  <line x1="21" y1="21" x2="16.65" y2="16.65" />
                </svg>
              </span>
              <input
                type="search"
                value={searchQuery}
                onFocus={() => setSearchFocused(true)}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search cards, gifts and designs"
                className="w-full rounded-full border border-[#d3cac0] bg-white/70 py-1.5 pl-9 pr-4 text-xs font-normal text-ink placeholder:text-[#6e7482] transition-colors focus:border-[#b55233] focus:bg-white focus:outline-none focus:ring-1 focus:ring-[#b55233] sm:text-sm"
              />
            </form>

            {/* Live Autocomplete Popover */}
            {searchFocused && (
              <div className="absolute left-0 right-0 top-full mt-2 rounded-2xl border border-[#e4d9cc] bg-[#fffbf6] p-3 shadow-xl z-50 animate-in fade-in zoom-in-95">
                {/* When query has matches */}
                {matchingProducts.length > 0 && (
                  <div className="mb-3">
                    <p className="px-2 text-[11px] font-bold uppercase tracking-wider text-[#8b919f]">
                      Matching Products
                    </p>
                    <div className="mt-1.5 space-y-1">
                      {matchingProducts.map((p) => (
                        <Link
                          key={p.id}
                          href={`/product/${p.slug}`}
                          onClick={closeImmediately}
                          className="flex items-center gap-2.5 rounded-xl p-1.5 hover:bg-[#f3eae0] transition-colors"
                        >
                          <div className="relative h-10 w-10 shrink-0 overflow-hidden rounded-md border border-[#e0d6c8] bg-white">
                            <Image src={p.image} alt={p.title} fill className="object-cover" />
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="text-xs font-semibold text-[#1e232e] truncate">{p.title}</p>
                            <p className="text-[11px] text-[#787f8d]">
                              {"artist" in p ? (p as any).artist : `$${p.price.toFixed(2)}`}
                            </p>
                          </div>
                        </Link>
                      ))}
                    </div>
                  </div>
                )}

                {/* Recent Searches */}
                {recentSearches.length > 0 && (
                  <div className="mb-2">
                    <p className="px-2 text-[11px] font-bold uppercase tracking-wider text-[#8b919f]">
                      Recent Searches
                    </p>
                    <div className="mt-1 flex flex-wrap gap-1.5 px-1">
                      {recentSearches.map((q) => (
                        <button
                          key={q}
                          type="button"
                          onClick={() => handleSuggestionClick(q)}
                          className="rounded-full bg-[#f2e7db] px-2.5 py-0.5 text-xs text-[#2e3340] hover:bg-[#e8dcce] transition-colors"
                        >
                          {q}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Popular Keywords */}
                <div className="pt-1 border-t border-[#ece2d8]">
                  <p className="px-2 text-[11px] font-bold uppercase tracking-wider text-[#8b919f]">
                    Popular
                  </p>
                  <div className="mt-1 flex flex-wrap gap-1.5 px-1">
                    {["Thanksgiving", "Wildflower", "Birthday Cards", "Stationery Box"].map((q) => (
                      <button
                        key={q}
                        type="button"
                        onClick={() => handleSuggestionClick(q)}
                        className="rounded-full border border-[#ded3c5] bg-white px-2.5 py-0.5 text-xs text-[#2e3340] hover:bg-[#f7efe6] transition-colors"
                      >
                        {q}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Favorites Heart Icon */}
          <Link
            href="/favorites"
            onClick={closeImmediately}
            className="relative flex h-9 w-9 items-center justify-center rounded-full text-[#2c3342] hover:bg-black/5 transition-transform active:scale-95"
            aria-label={`Favorites (${favoritesCount})`}
            title="Your Favorites"
          >
            <svg
              width="19"
              height="19"
              viewBox="0 0 24 24"
              fill={favoritesCount > 0 ? "#b55233" : "none"}
              stroke={favoritesCount > 0 ? "#b55233" : "currentColor"}
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
            </svg>
            {favoritesCount > 0 && (
              <span className="absolute -top-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full bg-[#b55233] text-[9px] font-bold text-white">
                {favoritesCount}
              </span>
            )}
          </Link>

          {/* Cart Pill */}
          <Link
            href="/cart"
            onClick={closeImmediately}
            className="flex items-center gap-1.5 rounded-full border border-[#1f2430] bg-transparent px-3 py-1 text-sm font-semibold text-[#1f2430] transition-transform hover:bg-black/5 active:scale-95 sm:px-3.5 sm:py-1.5"
            aria-label={`Shopping cart with ${localCartCount} items`}
          >
            <svg
              width="17"
              height="17"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M6 7h13l-1.5 9H8L6 3H3" />
              <circle cx="9" cy="20" r="1.2" />
              <circle cx="17" cy="20" r="1.2" />
            </svg>
            <span className="text-sm font-medium">{localCartCount}</span>
          </Link>

          {/* User Profile Avatar */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setUserDropdownOpen((o) => !o)}
              className="flex h-9 w-9 items-center justify-center rounded-full bg-[#1e232e] text-xs font-bold uppercase tracking-wide text-white transition-transform hover:opacity-90 active:scale-95"
              aria-label="User account menu"
              aria-expanded={userDropdownOpen}
            >
              {currentUser?.name?.charAt(0) || "A"}
            </button>
            {userDropdownOpen && (
              <div className="absolute right-0 top-full mt-2 w-52 rounded-xl border border-[#e4d8cb] bg-[#fffcf8] p-2 shadow-xl z-50 animate-in fade-in zoom-in-95">
                <div className="border-b border-[#ece2d8] px-3 py-2 text-xs text-[#737a88]">
                  Signed in as{" "}
                  <strong className="block text-[#1e232e] truncate font-semibold">
                    {currentUser?.name || "Alexandra Sterling"}
                  </strong>
                </div>
                <Link
                  href="/account"
                  onClick={closeImmediately}
                  className="block rounded-lg px-3 py-2 text-xs sm:text-sm text-[#2b313e] hover:bg-[#f3eae0] font-medium"
                >
                  My Account
                </Link>
                <Link
                  href="/account/orders"
                  onClick={closeImmediately}
                  className="block rounded-lg px-3 py-2 text-xs sm:text-sm text-[#2b313e] hover:bg-[#f3eae0] font-medium"
                >
                  My Orders &amp; Tracking
                </Link>
                <Link
                  href="/favorites"
                  onClick={closeImmediately}
                  className="block rounded-lg px-3 py-2 text-xs sm:text-sm text-[#2b313e] hover:bg-[#f3eae0] font-medium"
                >
                  Saved Favorites
                </Link>
                <Link
                  href="/cards/upload"
                  onClick={closeImmediately}
                  className="block rounded-lg px-3 py-2 text-xs sm:text-sm text-[#2b313e] hover:bg-[#f3eae0] font-medium"
                >
                  Upload an Image
                </Link>
                <div className="border-t border-[#ece2d8] my-1" />
                <button
                  type="button"
                  onClick={async () => {
                    closeImmediately();
                    await logout();
                    router.push("/");
                  }}
                  className="w-full rounded-lg px-3 py-2 text-left text-xs sm:text-sm text-[#b53333] hover:bg-red-50 font-medium"
                >
                  Sign Out
                </button>
              </div>
            )}
          </div>

          {/* Mobile Menu Toggle */}
          <button
            type="button"
            className="flex h-9 w-9 items-center justify-center rounded-full text-[#1e232e] hover:bg-black/5 md:hidden"
            aria-expanded={mobileMenuOpen}
            aria-label={mobileMenuOpen ? "Close menu" : "Open menu"}
            onClick={() => setMobileMenuOpen((o) => !o)}
          >
            {mobileMenuOpen ? (
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                <line x1="18" y1="6" x2="6" y2="18" />
                <line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            ) : (
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                <line x1="4" y1="6" x2="20" y2="6" />
                <line x1="4" y1="12" x2="20" y2="12" />
                <line x1="4" y1="18" x2="20" y2="18" />
              </svg>
            )}
          </button>
        </div>
      </div>

      {/* Floating Mega Menu Container */}
      {activeMenu && getActiveMenuData() && (
        <MegaMenu
          data={getActiveMenuData()!}
          isOpen={true}
          onClose={closeImmediately}
          onMouseEnter={cancelClose}
          onMouseLeave={scheduleClose}
        />
      )}

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="border-t border-[#ece2d8] bg-[#fbf5ee] px-4 py-4 md:hidden">
          <form onSubmit={handleSearchSubmit} className="mb-4">
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search cards, gifts and designs"
              className="w-full rounded-full border border-[#d3cac0] bg-white px-4 py-2 text-sm text-ink placeholder:text-[#6e7482] focus:outline-none"
            />
          </form>

          <div className="flex flex-col gap-1.5 font-medium text-[#2d323f]">
            <Link
              href="/cards?view=sizes"
              onClick={() => setMobileMenuOpen(false)}
              className="rounded-lg px-3 py-2 text-base hover:bg-[#f2e7db]"
            >
              Design your own
            </Link>
            <Link
              href="/cards"
              onClick={() => setMobileMenuOpen(false)}
              className="rounded-lg px-3 py-2 text-base hover:bg-[#f2e7db]"
            >
              Cards
            </Link>
            <Link
              href="/gifts"
              onClick={() => setMobileMenuOpen(false)}
              className="rounded-lg px-3 py-2 text-base hover:bg-[#f2e7db]"
            >
              Gifts
            </Link>
            <Link
              href="/business"
              onClick={() => setMobileMenuOpen(false)}
              className="rounded-lg px-3 py-2 text-base hover:bg-[#f2e7db]"
            >
              Business
            </Link>
            <Link
              href="/favorites"
              onClick={() => setMobileMenuOpen(false)}
              className="rounded-lg px-3 py-2 text-base hover:bg-[#f2e7db]"
            >
              Your Favorites ({favoritesCount})
            </Link>
            <Link
              href="/account"
              onClick={() => setMobileMenuOpen(false)}
              className="rounded-lg px-3 py-2 text-base hover:bg-[#f2e7db]"
            >
              My Account
            </Link>
          </div>
        </div>
      )}
    </header>
  );
}
