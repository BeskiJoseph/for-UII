"use client";

import { useEffect, useState } from "react";
import type { Money, Product } from "@magicalmails/configuration";
import { useMarketFormat } from "@/components/Price";
import { api } from "@/lib/api";

type MarketMoney = Record<"US", { amount: number }>;
type Options = {
  materials: { name: string; surcharge: MarketMoney }[];
  general: { days: number };
  premium: { days: number; fee: MarketMoney } | null;
};

export type Tier = "GENERAL" | "PREMIUM";

/**
 * Paper and print-speed choices, exactly as the admin set them up. The price shown here is for
 * convenience; the server works out the real price again at checkout.
 */
export function usePrintOptions(product: Product, basePrices: Record<"US", Money>) {
  const { market } = useMarketFormat();
  const [options, setOptions] = useState<Options | null>(null);
  const [paper, setPaper] = useState(product.papers[0]!);
  const [tier, setTier] = useState<Tier>("GENERAL");

  useEffect(() => {
    let live = true;
    api<Options>("GET", "/production-options")
      .then((o) => {
        if (!live) return;
        setOptions(o);
        const offered = o.materials.filter((m) => product.papers.includes(m.name));
        if (offered.length && !offered.some((m) => m.name === paper)) setPaper(offered[0]!.name);
      })
      .catch(() => { /* the choices fall back to the card's own list with no extra cost */ });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [product.slug]);

  const papers = options ? options.materials.filter((m) => product.papers.includes(m.name)) : product.papers.map((name) => ({ name, surcharge: null }));
  const paperExtra = (options?.materials.find((m) => m.name === paper)?.surcharge as MarketMoney | undefined)?.[market]?.amount ?? 0;
  const premiumExtra = tier === "PREMIUM" ? options?.premium?.fee?.[market]?.amount ?? 0 : 0;
  const basePrice = basePrices?.[market];
  const priceAvailable =
    typeof basePrice?.amount === "number" && basePrice.amount > 0 && basePrice.currency === "USD";
  // Never crash the editor when old database records have no USD price. A zero placeholder is
  // used internally only; the UI must not display it as a price or allow checkout.
  const safeBasePrice: Money = priceAvailable ? basePrice : { amount: 0, currency: "USD" };
  const unit: Money = { ...safeBasePrice, amount: safeBasePrice.amount + paperExtra + premiumExtra };

  return { options, papers, paper, setPaper, tier, setTier, unit, market, priceAvailable };
}

export function PrintOptionsFields({ state }: { state: ReturnType<typeof usePrintOptions> }) {
  const { format } = useMarketFormat();
  const { options, papers, paper, setPaper, tier, setTier, market } = state;
  const extra = (s: MarketMoney | null) => {
    const a = s?.[market]?.amount ?? 0;
    return a > 0 ? ` (+${format({ ...state.unit, amount: a })})` : "";
  };
  return (
    <>
      <label className="text-sm">Paper
        <select className="field mt-1" value={paper} onChange={(e) => setPaper(e.target.value)}>
          {papers.map((p) => <option key={p.name} value={p.name}>{p.name}{extra(p.surcharge)}</option>)}
        </select>
      </label>
      {options?.premium && (
        <fieldset className="text-sm sm:col-span-3">
          <legend className="font-medium">Printing speed</legend>
          <div className="mt-1 grid gap-2 sm:grid-cols-2">
            <label className={`card flex cursor-pointer items-start gap-2 p-3 ${tier === "GENERAL" ? "ring-2 ring-[var(--color-primary)]" : ""}`}>
              <input type="radio" name="tier" className="mt-1" checked={tier === "GENERAL"} onChange={() => setTier("GENERAL")} />
              <span><b>General</b><br /><span className="text-muted">Ready in about {options.general.days} days. No extra cost.</span></span>
            </label>
            <label className={`card flex cursor-pointer items-start gap-2 p-3 ${tier === "PREMIUM" ? "ring-2 ring-[var(--color-primary)]" : ""}`}>
              <input type="radio" name="tier" className="mt-1" checked={tier === "PREMIUM"} onChange={() => setTier("PREMIUM")} />
              <span><b>Premium</b>{extra(options.premium.fee)}<br /><span className="text-muted">Printed first, ready in about {options.premium.days} days.</span></span>
            </label>
          </div>
        </fieldset>
      )}
    </>
  );
}
