import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import { Breadcrumbs } from "@/components/catalogue/Breadcrumbs";
import { COLLECTIONS_DATA } from "@/lib/collections-data";

export const metadata: Metadata = {
  title: "Curated Collections | Magical Mails",
  description: "Browse our hand-selected seasonal and artistic collections.",
};

export default function CollectionsPage() {
  return (
    <div className="min-h-screen bg-[#fbf5ee] text-[#1e232e]">
      <div className="mx-auto max-w-[1340px] px-4 py-8 sm:px-6 lg:px-8">
        <Breadcrumbs items={[{ label: "Collections" }]} />

        <div className="mt-6 max-w-2xl border-b border-[#ece2d8] pb-6">
          <h1 className="font-heading text-3xl sm:text-5xl font-bold tracking-tight text-[#1a1f2c]">
            Curated Collections
          </h1>
          <p className="mt-2 text-base text-[#616876]">
            Carefully assembled suites of greeting cards, desk goods, and correspondence boxes united by paper, palette, and theme.
          </p>
        </div>

        <div className="mt-10 grid gap-8 sm:grid-cols-2">
          {COLLECTIONS_DATA.map((col) => (
            <Link
              key={col.slug}
              href={`/collections/${col.slug}`}
              className="group relative flex flex-col justify-between overflow-hidden rounded-3xl border border-[#ece2d8] bg-[#fffcf8] p-7 shadow-xs hover:border-[#d9cbbe] hover:shadow-md transition-all"
            >
              <div>
                <span className="inline-block rounded-full bg-[#faece0] px-3 py-1 text-xs font-bold uppercase tracking-wider text-[#b55233]">
                  {col.badge}
                </span>

                <h2 className="font-heading mt-3 text-2xl font-bold text-[#1e232e] group-hover:text-[#b55233] transition-colors">
                  {col.title}
                </h2>

                <p className="mt-1 font-heading text-sm italic text-[#556b57]">
                  {col.subtitle}
                </p>

                <p className="mt-3 text-xs sm:text-sm leading-relaxed text-[#596070] line-clamp-2">
                  {col.description}
                </p>
              </div>

              <div className="mt-6 flex items-center justify-between border-t border-[#ece2d8] pt-4">
                <span className="text-xs font-bold text-[#1e232e] group-hover:text-[#b55233]">
                  Explore {col.productSlugs.length} Curated Designs →
                </span>
                <div className="relative h-14 w-20 overflow-hidden rounded-lg border border-[#e2d8ca] bg-white">
                  <Image src={col.bannerImage} alt={col.title} fill className="object-cover" />
                </div>
              </div>
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}
