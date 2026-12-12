"use client";

import { create } from "zustand";
import type { Market } from "@magicalmails/configuration";

/**
 * The shop is single-currency (USD), sold worldwide, so there is no country to choose any more.
 * `market` is kept as a constant "US" so existing callers keep working without a per-visitor setting.
 */
type State = {
  market: Market;
};

export const MAX_QTY = 100;

export const useStore = create<State>()(() => ({
  market: "US",
}));
