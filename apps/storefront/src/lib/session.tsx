"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { Market, Money, Product } from "@magicalmails/configuration";
import { api, ApiError } from "./api";
import { useStore } from "./store";

export type User = { id: string; email: string; name: string; role: "CUSTOMER" };

export type CartItem = {
  id: string;
  designId: string;
  product: Product;
  paper: string;
  finish: string;
  tier: "GENERAL" | "PREMIUM";
  unit: { base: number; paper: number; premium: number; total: number };
  problem: string | null;
  quantity: number;
  previewPanel: string;
  lineTotal: number;
};

export type Quote = {
  market: Market;
  currency: "USD";
  subtotal: number;
  discount: number;
  shipping: number;
  tax: number;
  taxLabel: string;
  taxInclusive: boolean;
  taxPending: boolean;
  total: number;
};

type Ctx = {
  /** undefined while the first check is running */
  user: User | null | undefined;
  cart: { items: CartItem[]; quote: Quote } | null;
  refreshUser: () => Promise<void>;
  refreshCart: (region?: string) => Promise<void>;
  logout: () => Promise<void>;
};

const SessionContext = createContext<Ctx | null>(null);

export function SessionProvider({ children }: { children: React.ReactNode }) {
  const market = useStore((s) => s.market);
  const [user, setUser] = useState<User | null | undefined>(undefined);
  const [cart, setCart] = useState<Ctx["cart"]>(null);

  const refreshUser = useCallback(async () => {
    try {
      const r = await api<{ user: User }>("GET", "/auth/me");
      setUser(r.user);
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) setUser(null);
      else setUser((u) => u ?? null);
    }
  }, []);

  const refreshCart = useCallback(
    async (region?: string) => {
      try {
        const q = new URLSearchParams({ market });
        if (region) q.set("region", region);
        setCart(await api("GET", `/cart?${q}`));
      } catch {
        setCart(null);
      }
    },
    [market],
  );

  useEffect(() => {
    void refreshUser();
  }, [refreshUser]);

  useEffect(() => {
    if (user) void refreshCart();
    else setCart(null);
  }, [user, refreshCart]);

  const logout = useCallback(async () => {
    await api("POST", "/auth/logout", {}).catch(() => undefined);
    setUser(null);
    setCart(null);
  }, []);

  const value = useMemo(() => ({ user, cart, refreshUser, refreshCart, logout }), [user, cart, refreshUser, refreshCart, logout]);
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession() {
  const c = useContext(SessionContext);
  if (!c) throw new Error("useSession must be used inside SessionProvider");
  return c;
}

export type { Money };
