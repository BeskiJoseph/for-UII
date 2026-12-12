import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Image from "next/image";
import { Breadcrumbs } from "@/components/catalogue/Breadcrumbs";
import { ProductCard } from "@/components/catalogue/ProductCard";
import { getCollectionBySlug } from "@/lib/collections-data";
import { getAllProducts } from "@/lib/dummy-catalogue";

type Props = {
  params: Promise<{ slug: string }>;
};

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const col = getCollectionBySlug(slug);
  if (!col) return { title: "Collection Not Found | Magical Mails" };

  return {
    title: `${col.title} | Magical Mails`,
    description: col.description,
  };
}

export default async function CollectionDetailPage({ params }: Props) {
  const { slug } = await params;
  const col = getCollectionBySlug(slug);
  if (!col) notFound();

  const allProducts = getAllProducts();
  const products = allProducts.filter((p) => col.productSlugs.includes(p.slug));

  return (
    <div className="min-h-screen bg-[#fbf5ee] text-[#1e232e]">
      <div className="mx-auto max-w-[1340px] px-4 py-8 sm:px-6 lg:px-8">
        <Breadcrumbs items={[{ label: "Collections", href: "/collections" }, { label: col.title }]} />

        {/* Collection Banner */}
        <div className="mt-8 rounded-3xl border border-[#ece2d8] bg-[#fffcf8] p-8 sm:p-12 shadow-sm">
          <div className="grid gap-8 lg:grid-cols-[1.5fr_1fr] items-center">
            <div>
              <span className="rounded-full bg-[#faece0] px-3 py-1 text-xs font-bold uppercase tracking-wider text-[#b55233]">
                {col.badge}
              </span>
              <h1 className="font-heading mt-3 text-3xl sm:text-5xl font-bold tracking-tight text-[#1a1f2c]">
                {col.title}
              </h1>
              <p className="mt-2 font-heading text-base sm:text-lg italic text-[#556b57]">
                {col.subtitle}
              </p>
              <p className="mt-4 text-sm sm:text-base leading-relaxed text-[#596070]">
                {col.description}
              </p>
            </div>
            <div className="relative mx-auto aspect-[4/3] w-full max-w-[380px] overflow-hidden rounded-2xl border border-[#e5dcd0] bg-white shadow-md">
              <Image src={col.bannerImage} alt={col.title} fill className="object-cover" />
            </div>
          </div>
        </div>

        {/* Collection Grid */}
        <div className="mt-12">
          <div className="border-b border-[#ece2d8] pb-4 flex items-baseline justify-between">
            <h2 className="font-heading text-2xl font-bold text-[#1a1f2c]">
              Collection Items
            </h2>
            <span className="text-xs sm:text-sm text-[#79808f]">
              {products.length} {products.length === 1 ? "design" : "designs"}
            </span>
          </div>

          <div className="mt-8 grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 border-t border-l border-[#ece2d8]">
            {products.map((p) => (
              <div key={p.id} className="border-r border-b border-[#ece2d8] bg-[#fffcf8]">
                <ProductCard product={p} />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
