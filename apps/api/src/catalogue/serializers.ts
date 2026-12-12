import type { Layout, Product } from "../generated/prisma/client.js";

export type Money = { amount: number; currency: "USD" };

export type Region = {
  id: string;
  type: "text" | "image";
  x: number;
  y: number;
  width: number;
  height: number;
  label: string;
  maxChars?: number;
  defaultFontFamily?: string;
  defaultFontSize?: number;
  defaultColor?: string;
  aspectLock?: boolean;
};

export function productDto(p: Product) {
  return {
    id: p.id,
    slug: p.slug,
    name: p.name,
    blurb: p.blurb,
    flatMm: { w: p.flatW, h: p.flatH },
    foldedMm: p.foldedW && p.foldedH ? { w: p.foldedW, h: p.foldedH } : null,
    panels: p.panels,
    bleedMm: p.bleedMm,
    safeMm: p.safeMm,
    papers: p.papers,
    finishes: p.finishes,
    prices: p.prices as { US: Money },
    enabled: p.enabled,
    allowDownload: p.allowDownload,
    disabledReason: p.disabledReason ?? undefined,
    sample: p.sample,
  };
}

/** The public shape of a layout, safe to show customers. Internal workflow fields are deliberately absent. */
export function layoutDto(l: Layout) {
  return {
    id: l.id,
    productId: l.productId,
    name: l.name,
    category: l.category ?? null,
    description: l.description ?? null,
    hasCover: !!l.coverFile,
    backgroundFiles: l.backgroundFiles as Record<string, string>,
    regions: l.regions as Record<string, Region[]>,
    /** Selling price per card once the admin has priced it (customers see this). */
    price: (l.price ?? null) as { US: Money } | null,
    enabled: l.enabled,
    sortOrder: l.sortOrder,
    sample: l.sample,
  };
}

/** What the studio sees: the public shape plus owner, review status and (optionally) the canvas contents. */
export function studioDto(l: Layout, author: { id: string; name: string } | null, withDocument = false) {
  return {
    ...layoutDto(l),
    status: l.status,
    version: l.version,
    reviewNote: l.reviewNote,
    submittedAt: l.submittedAt,
    decidedAt: l.decidedAt,
    author,
    artFiles: l.artFiles as Record<string, string>,
    ...(withDocument ? { document: l.document as Record<string, unknown> } : {}),
    publishedAt: l.publishedAt,
    createdAt: l.createdAt,
    updatedAt: l.updatedAt,
  };
}

/** Print size of one panel including bleed, in millimetres. */
export function panelSizeMm(p: Pick<Product, "flatW" | "flatH" | "foldedW" | "bleedMm">) {
  const trimW = p.foldedW ?? p.flatW;
  return { w: trimW + 2 * p.bleedMm, h: p.flatH + 2 * p.bleedMm };
}
