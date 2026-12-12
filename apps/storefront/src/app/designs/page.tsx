import type { Metadata } from "next";
import Link from "next/link";
import { getLayouts, getProducts, PUBLIC_API } from "@/lib/api";

export const metadata: Metadata = {
  title: "Ready-made designs",
  description: "Finished card designs by our designers. Add your own words and photos, then order.",
};
export const revalidate = 60;

type Props = { searchParams: Promise<{ card?: string }> };

export default async function ReadyMadePage({ searchParams }: Props) {
  const { card } = await searchParams;
  const [products, layouts] = await Promise.all([getProducts(), getLayouts()]);
  const byId = new Map(products.filter((p) => p.enabled).map((p) => [p.id, p]));

  // Only designs whose front is finished, for cards that can be ordered today.
  const all = layouts.flatMap((l) => {
    const p = byId.get(l.productId);
    const cover = p ? (p.panels.includes("front") ? "front" : p.panels[0]!) : null;
    return p && cover && l.backgroundFiles[cover] ? [{ l, p, cover }] : [];
  });

  const sizes = Array.from(new Map(all.map((x) => [x.p.slug, x.p])).values());
  const chosen = sizes.find((p) => p.slug === card);
  const shown = chosen ? all.filter((x) => x.p.slug === chosen.slug) : all;

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:py-12">
      <h1 className="text-3xl font-semibold sm:text-4xl md:text-5xl">Ready-made designs</h1>
      <p className="mt-3 max-w-xl text-muted">
        Finished cards made by our designers. Pick one, add your own words and photos in the boxes provided, and order.
        Want full control instead? <Link href="/cards" className="underline">Design your own</Link>.
      </p>

      {sizes.length > 1 && (
        <nav aria-label="Filter by card size" className="mt-6 flex flex-wrap gap-2 sm:mt-8">
          <Link href="/designs" className={`btn ${chosen ? "btn-ghost" : "btn-secondary"}`} aria-current={chosen ? undefined : "page"}>All sizes</Link>
          {sizes.map((p) => (
            <Link key={p.id} href={`/designs?card=${p.slug}`} className={`btn ${chosen?.slug === p.slug ? "btn-secondary" : "btn-ghost"}`} aria-current={chosen?.slug === p.slug ? "page" : undefined}>
              {p.name}
            </Link>
          ))}
        </nav>
      )}

      {shown.length === 0 ? (
        <div role="status" className="card mt-10 max-w-xl p-6">
          <h2 className="text-xl font-semibold">New designs are on the way</h2>
          <p className="mt-1 text-muted">Nothing is ready to order here yet. You can still make your own card from a blank page.</p>
          <Link href="/cards" className="btn btn-primary mt-4">Design your own</Link>
        </div>
      ) : (
        <ul className="mt-8 grid grid-cols-2 gap-3 sm:gap-5 md:grid-cols-3 lg:grid-cols-4">
          {shown.map(({ l, p, cover }) => {
            const ratio = p.flatMm.w / (p.foldedMm ? 2 : 1) / p.flatMm.h;
            return (
              <li key={l.id}>
                <Link href={`/design/${p.slug}?layout=${l.id}`} className="card tilt-hover block h-full overflow-hidden">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={l.hasCover ? `${PUBLIC_API}/v1/layouts/${l.id}/cover?w=480` : `${PUBLIC_API}/v1/layouts/${l.id}/panels/${cover}/preview?w=480`} alt="" className="block w-full" style={{ aspectRatio: l.hasCover ? undefined : String(ratio) }} loading="lazy" />
                  <div className="p-3">
                    <p className="font-semibold">{l.name}</p>
                    <p className="text-sm text-muted">{p.name}{l.category ? ` · ${l.category}` : ""}</p>
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
