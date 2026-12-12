import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ProductListingPage } from "@/components/catalogue/ProductListingPage";
import { CardArt } from "@/components/CardArt";
import { Price } from "@/components/Price";
import { getProducts, getTemplates } from "@/lib/api";

export const metadata: Metadata = {
  title: "Cards | Magical Mails",
  description: "Explore our collection of personalised cards for birthdays, holidays, invitations, and everyday moments.",
};

type Props = {
  searchParams: Promise<{ view?: string; search?: string; filters?: string }>;
};

export default async function CardsPage({ searchParams }: Props) {
  const { view } = await searchParams;

  // If user explicitly asks for size chooser (e.g., from "Choose size" link)
  if (view === "sizes") {
    const [products, templates] = await Promise.all([getProducts(), getTemplates()]);
    return (
      <div className="mx-auto max-w-6xl px-4 py-12">
        <h1 className="text-4xl font-semibold md:text-5xl">Design your own</h1>
        <p className="mt-3 max-w-xl text-muted">
          Step 1: choose a card size. Step 2: design it your way, from a blank page or a starting style. Every card is printed on quality paper.
          Prefer a finished design? See the <Link href="/cards" className="underline">cards collection</Link>.
        </p>
        <ul className="mt-10 grid gap-6 sm:grid-cols-2">
          {products.map((p, i) => {
            const ratio = p.flatMm.w / (p.foldedMm ? 2 : 1) / p.flatMm.h;
            return (
              <li key={p.id} className="card flex flex-col overflow-hidden sm:flex-row">
                <div className="w-full shrink-0 bg-[color-mix(in_srgb,var(--color-accent)_14%,var(--color-paper))] p-4 sm:w-2/5">
                  <div className="mx-auto w-1/2 overflow-hidden rounded-sm shadow-[var(--shadow-card)] sm:w-full" style={{ aspectRatio: String(ratio) }}>
                    <CardArt template={templates[(i + 1) % templates.length]!} ratio={ratio} />
                  </div>
                </div>
                <div className="flex flex-1 flex-col p-4 sm:p-5">
                  <h2 className="text-xl font-semibold">{p.name}</h2>
                  <p className="mt-1 text-sm text-muted">
                    {p.foldedMm ? `${p.foldedMm.w} × ${p.foldedMm.h} mm folded` : `${p.flatMm.w} × ${p.flatMm.h} mm`}
                  </p>
                  <p className="mt-2 text-muted">{p.blurb}</p>
                  <div className="mt-auto flex flex-wrap items-center justify-between gap-3 pt-4">
                    <span className="text-lg font-semibold sm:text-base"><Price prices={p.prices} /></span>
                    {p.enabled ? (
                      <Link href={`/cards/${p.slug}`} className="btn btn-primary w-full text-center sm:w-auto" aria-label={`Choose ${p.name}`}>Choose size</Link>
                    ) : (
                      <span className="text-sm font-medium" style={{ color: "var(--color-warning)" }}>Coming soon</span>
                    )}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    );
  }

  return (
    <Suspense fallback={<div className="min-h-screen bg-[#fbf5ee] p-8 text-center text-sm text-[#737a88]">Loading designs...</div>}>
      <ProductListingPage section="cards" />
    </Suspense>
  );
}
