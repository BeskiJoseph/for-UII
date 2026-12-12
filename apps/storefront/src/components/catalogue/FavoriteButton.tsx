"use client";

import { useState, useEffect } from "react";

interface FavoriteButtonProps {
  productId: string;
  className?: string;
  size?: "sm" | "md" | "lg";
}

export function FavoriteButton({
  productId,
  className = "",
  size = "md",
}: FavoriteButtonProps) {
  const [isFav, setIsFav] = useState(false);

  useEffect(() => {
    try {
      const stored = localStorage.getItem("magicalmails_favorites");
      if (stored) {
        const ids: string[] = JSON.parse(stored);
        setIsFav(ids.includes(productId));
      }
    } catch {
      // Ignore localStorage errors
    }
  }, [productId]);

  const toggleFavorite = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();

    try {
      const stored = localStorage.getItem("magicalmails_favorites");
      let ids: string[] = stored ? JSON.parse(stored) : [];
      if (ids.includes(productId)) {
        ids = ids.filter((id) => id !== productId);
        setIsFav(false);
      } else {
        ids.push(productId);
        setIsFav(true);
      }
      localStorage.setItem("magicalmails_favorites", JSON.stringify(ids));
      window.dispatchEvent(new CustomEvent("favorites-updated", { detail: { ids } }));
    } catch {
      setIsFav(!isFav);
    }
  };

  const iconSizes = {
    sm: "w-4 h-4",
    md: "w-5 h-5",
    lg: "w-6 h-6",
  };

  const buttonSizes = {
    sm: "w-8 h-8",
    md: "w-9 h-9",
    lg: "w-11 h-11",
  };

  return (
    <button
      type="button"
      onClick={toggleFavorite}
      aria-label={isFav ? "Remove from favorites" : "Save to favorites"}
      className={`relative z-10 flex items-center justify-center rounded-full transition-transform active:scale-90 hover:scale-110 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
        buttonSizes[size]
      } ${
        isFav
          ? "bg-[#fff5f2] text-[#d93829] shadow-xs"
          : "bg-white/80 backdrop-blur-xs text-[#5e6677] hover:bg-white hover:text-[#1e232e] shadow-xs"
      } ${className}`}
    >
      <svg
        viewBox="0 0 24 24"
        className={iconSizes[size]}
        fill={isFav ? "currentColor" : "none"}
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
      </svg>
    </button>
  );
}
