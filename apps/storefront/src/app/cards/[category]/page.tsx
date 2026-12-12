import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { CardArt } from "@/components/CardArt";
import { Price } from "@/components/Price";
import { getLayouts, getProduct, getTemplates } from "@/lib/api";
import { ProductListingPage } from "@/components/catalogue/ProductListingPage";
import { CATEGORY_METADATA } from "@/lib/dummy-catalogue";

type Props = { params: Promise<{ category: string }> };

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { category } = await params;
  const p = await getProduct(category);
  if (p) return { title: `${p.name} | Magical Mails`, description: p.blurb };

  const catMeta = CATEGORY_METADATA[`cards/${category}`];
  if (catMeta) return { title: `${catMeta.title} | Magical Mails`, description: catMeta.description };

  return { title: `${category.replace(/-/g, " ")} Cards | Magical Mails` };
}

export default async function CardCategoryPage({ params }: Props) {
  const { category } = await params;

  // 1. Check if this is an existing print size product (e.g. classic-flat-5x7, folded-a6)
  const p = await getProduct(category);
  if (p) {
    const [templates, layouts] = await Promise.all([getTemplates(), getLayouts(category)]);
    const coverPanel = p.panels.includes("front") ? "front" : p.panels[0]!;
    const ready = layouts.filter((l) => l.backgroundFiles[coverPanel]);
    const ratio = p.flatMm.w / (p.foldedMm ? 2 : 1) / p.flatMm.h;

    return (
      <div className="mx-auto max-w-6xl px-4 py-10">
        <nav aria-label="Breadcrumb" className="text-sm text-muted">
          <Link href="/cards?view=sizes" className="hover:text-ink">Sizes</Link> / <span aria-current="page">{p.name}</span>
        </nav>

        <div className="mt-6 grid gap-6 sm:gap-10 md:grid-cols-2">
          <div className="card bg-[color-mix(in_srgb,var(--color-accent)_14%,var(--color-paper))] p-4 sm:p-8">
            <div className="mx-auto w-[85%] sm:w-[70%] overflow-hidden rounded-sm shadow-[var(--shadow-lift)]" style={{ aspectRatio: String(ratio) }}>
              {templates[0] && <CardArt template={templates[0]} ratio={ratio} title={`${p.name} preview`} />}
            </div>
          </div>

          <div>
            <h1 className="text-3xl font-semibold sm:text-4xl md:text-5xl">{p.name}</h1>
            <p className="mt-2 text-base text-muted sm:mt-3 sm:text-lg">{p.blurb}</p>
            <p className="mt-4 text-2xl font-semibold sm:mt-5 sm:text-3xl"><Price prices={p.prices} /></p>
            <p className="mt-1 text-sm text-muted">Order 5 or more for 5% off, 10 or more for 10% off. Tax and shipping are shown at checkout.</p>

            <dl className="mt-6 grid grid-cols-[auto_1fr] gap-x-4 sm:gap-x-6 gap-y-2 text-sm">
              <dt className="text-muted">Size</dt>
              <dd>{p.foldedMm ? `${p.foldedMm.w} × ${p.foldedMm.h} mm folded (${p.flatMm.w} × ${p.flatMm.h} mm flat)` : `${p.flatMm.w} × ${p.flatMm.h} mm`}</dd>
              <dt className="text-muted">Paper</dt>
              <dd>{p.papers.join(", ")}</dd>
            </dl>

            <div className="mt-8 flex flex-wrap gap-3">
              <Link href={`/design/${p.slug}`} className="btn btn-primary">Start from blank</Link>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // 2. Otherwise it's a category listing page (e.g. /cards/holidays, /cards/birthday)
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#fbf5ee] p-8 text-center text-sm text-[#737a88]">Loading designs...</div>}>
      <ProductListingPage section="cards" categorySlug={category} />
    </Suspense>
  );
}
