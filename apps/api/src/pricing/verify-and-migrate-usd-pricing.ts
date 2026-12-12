import { products as canonicalProducts } from "@magicalmails/configuration";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client.js";
import { config } from "../config.js";

type MoneyEntry = { amount?: number; currency?: string };
type MoneyRecord = Record<string, MoneyEntry>;

export interface PricingAuditReport {
  timestamp: string;
  database: string;
  products: {
    total: number;
    validUsd: number;
    missingUsd: { id: string; slug: string; name: string; prices: unknown }[];
  };
  layouts: {
    total: number;
    published: number;
    publishedWithValidUsd: number;
    publishedMissingUsd: { id: string; name: string; price: unknown }[];
  };
  materials: {
    total: number;
    active: number;
    missingUsd: { id: string; name: string; surcharge: unknown }[];
  };
  settings: {
    premiumEnabled: boolean;
    validUsdFee: boolean;
    fee: unknown;
  };
  historicalOrders: {
    total: number;
    byCurrency: Record<string, { count: number; totalAmount: number }>;
  };
  actionsRequired: string[];
}

export async function auditAndVerifyPricing(
  prisma: PrismaClient,
  options: { dryRun?: boolean; applySafeDefaults?: boolean; applyCanonicalProducts?: boolean } = { dryRun: true },
): Promise<PricingAuditReport> {
  const [products, layouts, materials, settings, orders] = await Promise.all([
    prisma.product.findMany(),
    prisma.layout.findMany(),
    prisma.material.findMany(),
    prisma.productionSetting.findUnique({ where: { id: "main" } }),
    prisma.order.findMany({ select: { id: true, currency: true, total: true, status: true } }),
  ]);

  const missingUsdProducts: PricingAuditReport["products"]["missingUsd"] = [];
  let validUsdProducts = 0;
  for (const p of products) {
    const prices = p.prices as MoneyRecord | null | undefined;
    const us = prices?.US;
    if (typeof us?.amount === "number" && us.amount > 0 && us.currency === "USD") {
      validUsdProducts++;
    } else {
      missingUsdProducts.push({ id: p.id, slug: p.slug, name: p.name, prices: p.prices });
    }
  }

  const publishedMissingUsd: PricingAuditReport["layouts"]["publishedMissingUsd"] = [];
  let publishedCount = 0;
  let publishedValidCount = 0;
  for (const l of layouts) {
    if (l.enabled || l.status === "PUBLISHED") {
      publishedCount++;
      const price = l.price as MoneyRecord | null | undefined;
      const us = price?.US;
      if (typeof us?.amount === "number" && us.amount > 0 && us.currency === "USD") {
        publishedValidCount++;
      } else {
        publishedMissingUsd.push({ id: l.id, name: l.name, price: l.price });
      }
    }
  }

  const missingUsdMaterials: PricingAuditReport["materials"]["missingUsd"] = [];
  let activeMaterials = 0;
  for (const m of materials) {
    if (m.active) activeMaterials++;
    const sur = m.surcharge as MoneyRecord | null | undefined;
    const us = sur?.US;
    if (typeof us?.amount !== "number" || us.currency !== "USD") {
      missingUsdMaterials.push({ id: m.id, name: m.name, surcharge: m.surcharge });
    }
  }

  const settingsFee = settings?.premiumFee as MoneyRecord | null | undefined;
  const validSettingsUsd = typeof settingsFee?.US?.amount === "number" && settingsFee.US.currency === "USD";

  const byCurrency: Record<string, { count: number; totalAmount: number }> = {};
  for (const o of orders) {
    const curr = o.currency || "UNKNOWN";
    if (!byCurrency[curr]) byCurrency[curr] = { count: 0, totalAmount: 0 };
    byCurrency[curr].count++;
    byCurrency[curr].totalAmount += o.total;
  }

  const actionsRequired: string[] = [];
  if (missingUsdProducts.length > 0) {
    actionsRequired.push(
      `${missingUsdProducts.length} product(s) missing valid USD price. Do NOT auto-convert from INR/CAD; enter intentional USD pricing in admin catalogue.`,
    );
  }
  if (publishedMissingUsd.length > 0) {
    actionsRequired.push(
      `${publishedMissingUsd.length} published layout(s) missing USD price. Admin must set prices in Studio before publishing.`,
    );
  }
  if (missingUsdMaterials.length > 0) {
    actionsRequired.push(
      `${missingUsdMaterials.length} material(s) missing USD surcharge.`,
    );
  }
  if (!validSettingsUsd) {
    actionsRequired.push("Production setting premiumFee is missing valid USD fee configuration.");
  }

  // Safe default migration for materials/settings ONLY if explicitly requested and safe
  if (!options.dryRun && options.applySafeDefaults) {
    for (const m of missingUsdMaterials) {
      const existing = (m.surcharge ?? {}) as MoneyRecord;
      const updated = { ...existing, US: { amount: 0, currency: "USD" } };
      await prisma.material.update({ where: { id: m.id }, data: { surcharge: updated } });
    }
    if (!validSettingsUsd && settings) {
      const existing = (settingsFee ?? {}) as MoneyRecord;
      const updated = { ...existing, US: { amount: 0, currency: "USD" } };
      await prisma.productionSetting.update({ where: { id: "main" }, data: { premiumFee: updated } });
    }
  }

  // Canonical product pricing from configuration package (intentional USD pricing, never auto-converted)
  if (!options.dryRun && options.applyCanonicalProducts) {
    for (const p of products) {
      const canonical = canonicalProducts.find((cp) => cp.slug === p.slug);
      if (canonical && canonical.prices?.US) {
        const existing = (p.prices ?? {}) as MoneyRecord;
        const updated = { ...existing, US: canonical.prices.US };
        await prisma.product.update({ where: { id: p.id }, data: { prices: updated } });
      }
    }
  }

  return {
    timestamp: new Date().toISOString(),
    database: config.DATABASE_URL.replace(/:[^:@]+@/, ":***@"),
    products: { total: products.length, validUsd: validUsdProducts, missingUsd: missingUsdProducts },
    layouts: { total: layouts.length, published: publishedCount, publishedWithValidUsd: publishedValidCount, publishedMissingUsd },
    materials: { total: materials.length, active: activeMaterials, missingUsd: missingUsdMaterials },
    settings: { premiumEnabled: settings?.premiumEnabled ?? false, validUsdFee: validSettingsUsd, fee: settings?.premiumFee },
    historicalOrders: { total: orders.length, byCurrency },
    actionsRequired,
  };
}

async function main() {
  const isApplyDefaults = process.argv.includes("--apply-safe-defaults") || process.argv.includes("--apply-all-safe");
  const isApplyProducts = process.argv.includes("--apply-canonical-products") || process.argv.includes("--apply-all-safe");
  const isApply = isApplyDefaults || isApplyProducts;
  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: config.DATABASE_URL }) });
  try {
    console.log(`[Pricing Audit] Running ${isApply ? "MIGRATION" : "DRY-RUN AUDIT"}...`);
    const report = await auditAndVerifyPricing(prisma, {
      dryRun: !isApply,
      applySafeDefaults: isApplyDefaults,
      applyCanonicalProducts: isApplyProducts,
    });
    console.log(JSON.stringify(report, null, 2));
    if (report.actionsRequired.length > 0) {
      console.warn("\n[ATTENTION REQUIRED]");
      for (const a of report.actionsRequired) console.warn(`- ${a}`);
    } else {
      console.log("\n[OK] All active products, published layouts, materials, and settings have valid USD pricing.");
    }
  } finally {
    await prisma.$disconnect();
  }
}

if (process.argv[1] && process.argv[1].endsWith("verify-and-migrate-usd-pricing.ts")) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
