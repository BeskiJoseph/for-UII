import { describe, expect, it } from "vitest";
import { priceItems, priceItemsStrict, type PricedItem } from "./unit-price.js";
import type { PrismaService } from "../prisma/prisma.service.js";

function mockPrisma(overrides?: { surcharge?: unknown; premiumFee?: unknown; premiumEnabled?: boolean }): PrismaService {
  return {
    material: {
      findMany: async () => [
        {
          name: "matte",
          active: true,
          surcharge: overrides?.surcharge ?? { US: { amount: 150, currency: "USD" } },
        },
      ],
    },
    productionSetting: {
      findUnique: async () => ({
        id: "default",
        premiumEnabled: overrides?.premiumEnabled ?? true,
        premiumFee: overrides?.premiumFee ?? { US: { amount: 300, currency: "USD" } },
      }),
    },
  } as unknown as PrismaService;
}

const validProduct = {
  id: "prod-1",
  name: "Classic Card",
  enabled: true,
  papers: ["matte"],
  prices: { US: { amount: 500, currency: "USD" } },
};

const validLayout = {
  id: "lay-1",
  name: "Floral Layout",
  status: "PUBLISHED",
  enabled: true,
  price: { US: { amount: 800, currency: "USD" } },
};

describe("unit-price USD pricing validation", () => {
  it("calculates correct unit price with product base price, paper surcharge, and premium fee", async () => {
    const prisma = mockPrisma();
    const items: PricedItem[] = [
      {
        paper: "matte",
        tier: "PREMIUM",
        product: validProduct,
        design: { layout: null },
      },
    ];

    const result = await priceItemsStrict(prisma, "US", items);
    expect(result).toHaveLength(1);
    expect(result[0]!.base).toBe(500);
    expect(result[0]!.paper).toBe(150);
    expect(result[0]!.premium).toBe(300);
    expect(result[0]!.unit).toBe(500 + 150 + 300);
  });

  it("calculates correct unit price with custom layout price instead of base product price", async () => {
    const prisma = mockPrisma();
    const items: PricedItem[] = [
      {
        paper: "matte",
        tier: "GENERAL",
        product: validProduct,
        design: { layout: validLayout },
      },
    ];

    const result = await priceItemsStrict(prisma, "US", items);
    expect(result).toHaveLength(1);
    expect(result[0]!.base).toBe(800); // Layout price
    expect(result[0]!.paper).toBe(150);
    expect(result[0]!.premium).toBe(0);
    expect(result[0]!.unit).toBe(800 + 150);
  });

  it("fails defensively when product lacks US price key (never defaults to 0)", async () => {
    const prisma = mockPrisma();
    const items: PricedItem[] = [
      {
        paper: "matte",
        tier: "GENERAL",
        product: { ...validProduct, prices: { IN: { amount: 50000, currency: "INR" } } as never },
        design: { layout: null },
      },
    ];

    await expect(priceItemsStrict(prisma, "US", items)).rejects.toThrow(
      /is not available in USD/i,
    );
  });

  it("fails defensively when layout lacks US price key (NEVER silently falls back to product price)", async () => {
    const prisma = mockPrisma();
    const items: PricedItem[] = [
      {
        paper: "matte",
        tier: "GENERAL",
        product: validProduct,
        design: {
          layout: {
            ...validLayout,
            price: { IN: { amount: 70000, currency: "INR" } } as never,
          },
        },
      },
    ];

    await expect(priceItemsStrict(prisma, "US", items)).rejects.toThrow(
      /does not have valid USD pricing/i,
    );
  });

  it("rejects non-USD currency codes on products or layouts", async () => {
    const prisma = mockPrisma();
    const items: PricedItem[] = [
      {
        paper: "matte",
        tier: "GENERAL",
        product: validProduct,
        design: {
          layout: {
            ...validLayout,
            price: { US: { amount: 800, currency: "CAD" as never } },
          },
        },
      },
    ];

    await expect(priceItemsStrict(prisma, "US", items)).rejects.toThrow(
      /does not have valid USD pricing/i,
    );
  });

  it("rejects non-integer or zero/negative prices", async () => {
    const prisma = mockPrisma();
    const items: PricedItem[] = [
      {
        paper: "matte",
        tier: "GENERAL",
        product: {
          ...validProduct,
          prices: { US: { amount: -50, currency: "USD" } },
        },
        design: { layout: null },
      },
    ];

    await expect(priceItemsStrict(prisma, "US", items)).rejects.toThrow(
      /is not available in USD/i,
    );
  });

  it("fails defensively when material surcharge lacks valid USD structure", async () => {
    const prisma = mockPrisma({ surcharge: { IN: { amount: 100, currency: "INR" } } });
    const items: PricedItem[] = [
      {
        paper: "matte",
        tier: "GENERAL",
        product: validProduct,
        design: { layout: null },
      },
    ];

    await expect(priceItemsStrict(prisma, "US", items)).rejects.toThrow(
      /Paper surcharge for "matte" is not configured for USD/i,
    );
  });

  it("fails defensively when premium fee lacks valid USD structure", async () => {
    const prisma = mockPrisma({ premiumFee: { IN: { amount: 200, currency: "INR" } } });
    const items: PricedItem[] = [
      {
        paper: "matte",
        tier: "PREMIUM",
        product: validProduct,
        design: { layout: null },
      },
    ];

    await expect(priceItemsStrict(prisma, "US", items)).rejects.toThrow(
      /Premium printing fee is not configured for USD/i,
    );
  });

  it("rejects disabled products and unpublished/disabled layouts", async () => {
    const prisma = mockPrisma();
    const disabledProdItems: PricedItem[] = [
      {
        paper: "matte",
        tier: "GENERAL",
        product: { ...validProduct, enabled: false },
        design: { layout: null },
      },
    ];
    await expect(priceItemsStrict(prisma, "US", disabledProdItems)).rejects.toThrow(
      /is no longer available/i,
    );

    const unpublishedLayoutItems: PricedItem[] = [
      {
        paper: "matte",
        tier: "GENERAL",
        product: validProduct,
        design: { layout: { ...validLayout, status: "DRAFT" } },
      },
    ];
    await expect(priceItemsStrict(prisma, "US", unpublishedLayoutItems)).rejects.toThrow(
      /is no longer available/i,
    );
  });

  it("priceItems returns non-fatal problem description for cart listing instead of crashing", async () => {
    const prisma = mockPrisma();
    const items: PricedItem[] = [
      {
        paper: "matte",
        tier: "GENERAL",
        product: { ...validProduct, enabled: false },
        design: { layout: null },
      },
    ];

    const result = await priceItems(prisma, "US", items);
    expect(result).toHaveLength(1);
    expect(result[0]!.problem).toBe("Classic Card is no longer available.");
    expect(result[0]!.unit).toBe(650);
  });
});
