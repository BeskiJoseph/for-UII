"use client";

import { formatMoney, markets, type Money } from "@magicalmails/configuration";
import type { Market } from "@magicalmails/configuration";

const LOCALE = markets.US.locale;

export function Price({ prices, suffix }: { prices?: Record<Market, Money> | null; suffix?: string }) {
  const money = prices?.US;
  if (!money || typeof money.amount !== "number") {
    return <span>—{suffix ? <span className="text-muted"> {suffix}</span> : null}</span>;
  }
  return (
    <span>
      {formatMoney(money, LOCALE)}
      {suffix ? <span className="text-muted"> {suffix}</span> : null}
    </span>
  );
}

/** Single-currency (USD) formatter. `market` is kept for call-site compatibility; it is always "US". */
export function useMarketFormat() {
  return {
    market: "US" as Market,
    format: (m: Money) => formatMoney(m, LOCALE),
  };
}
