import { BadRequestException } from "@nestjs/common";
import type { Tier } from "../generated/prisma/client.js";
import { loadProductionSettings } from "../catalogue/config.controller.js";
import type { PrismaService } from "../prisma/prisma.service.js";
import type { Market } from "../pricing/pricing.js";

type MoneyRecord = Record<string, { amount?: number; currency?: string }>;

export type UnitPrice = { base: number; paper: number; premium: number; unit: number };

export type PricedItem = {
  paper: string;
  tier: Tier;
  product: { prices: unknown; papers: string[]; enabled: boolean; name: string };
  design: { layout: { status: string; price: unknown; name: string } | null };
};

/**
 * The one place a card's price is worked out, always on the server:
 *   base    = the published template's price, or the card type's price for a blank design
 *   paper   = the surcharge the admin set on the chosen material
 *   premium = the Premium fee, only when Premium is chosen and turned on
 * Throws a customer-readable error when an option is no longer offered or pricing is missing/invalid.
 */
export type PricedLine = UnitPrice & { problem: string | null };

/** Prices every item and reports, per item, anything that is no longer offered or improperly priced. */
export async function priceItems(prisma: PrismaService, market: Market, items: PricedItem[]): Promise<PricedLine[]> {
  const [materials, settings] = await Promise.all([
    prisma.material.findMany({ where: { active: true } }),
    loadProductionSettings(prisma),
  ]);

  const materialMap = new Map(materials.map((m) => [m.name, m.surcharge as MoneyRecord]));

  return items.map((i) => {
    let problem: string | null = null;
    if (!i.product.enabled) {
      problem = `${i.product.name} is no longer available.`;
    } else if (i.design.layout && i.design.layout.status !== "PUBLISHED") {
      problem = `The template "${i.design.layout.name}" is no longer available.`;
    } else if (!i.product.papers.includes(i.paper) || !materialMap.has(i.paper)) {
      problem = `${i.paper} paper is no longer offered for ${i.product.name}. Choose another paper.`;
    } else if (i.tier === "PREMIUM" && !settings.premiumEnabled) {
      problem = "Premium printing is not available right now. Choose General.";
    }

    let base = 0;
    if (i.design.layout) {
      const layoutPrices = i.design.layout.price as MoneyRecord | null | undefined;
      const entry = layoutPrices?.[market];
      if (!entry || typeof entry.amount !== "number" || entry.amount <= 0 || (entry.currency && entry.currency !== "USD")) {
        problem = problem || `The template "${i.design.layout.name}" does not have valid USD pricing configured.`;
      } else {
        base = entry.amount;
      }
    } else {
      const prodPrices = i.product.prices as MoneyRecord | null | undefined;
      const entry = prodPrices?.[market];
      if (!entry || typeof entry.amount !== "number" || entry.amount <= 0 || (entry.currency && entry.currency !== "USD")) {
        problem = problem || `Pricing for ${i.product.name} is not available in USD.`;
      } else {
        base = entry.amount;
      }
    }

    const matSurcharge = materialMap.get(i.paper);
    let paper = 0;
    if (matSurcharge) {
      const entry = matSurcharge[market];
      if (!entry || typeof entry.amount !== "number" || entry.amount < 0 || (entry.currency && entry.currency !== "USD")) {
        problem = problem || `Paper surcharge for "${i.paper}" is not configured for USD.`;
      } else {
        paper = entry.amount;
      }
    }

    let premium = 0;
    if (i.tier === "PREMIUM") {
      const premFee = (settings.premiumFee as MoneyRecord)?.[market];
      if (!premFee || typeof premFee.amount !== "number" || premFee.amount < 0 || (premFee.currency && premFee.currency !== "USD")) {
        problem = problem || "Premium printing fee is not configured for USD.";
      } else {
        premium = premFee.amount;
      }
    }

    return { base, paper, premium, unit: base + paper + premium, problem };
  });
}

/** Same as priceItems but refuses to continue when any item has a problem (used when adding and at checkout). */
export async function priceItemsStrict(prisma: PrismaService, market: Market, items: PricedItem[]): Promise<UnitPrice[]> {
  const lines = await priceItems(prisma, market, items);
  const bad = lines.find((l) => l.problem);
  if (bad) throw new BadRequestException(bad.problem);
  return lines;
}
