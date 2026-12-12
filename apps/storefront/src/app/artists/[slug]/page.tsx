import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Image from "next/image";
import { Breadcrumbs } from "@/components/catalogue/Breadcrumbs";
import { ProductCard } from "@/components/catalogue/ProductCard";
import { getArtistBySlug } from "@/lib/artists-data";
import { getAllProducts } from "@/lib/dummy-catalogue";

type Props = {
  params: Promise<{ slug: string }>;
};

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const artist = getArtistBySlug(slug);
  if (!artist) return { title: "Artist Not Found | Magical Mails" };

  return {
    title: `${artist.name} Collection | Magical Mails`,
    description: artist.bio,
  };
}

export default async function ArtistProfilePage({ params }: Props) {
  const { slug } = await params;
  const artist = getArtistBySlug(slug);
  if (!artist) notFound();

  const allProducts = getAllProducts();
  const artistProducts = allProducts.filter(
    (p) =>
      artist.portfolioSlugs.includes(p.slug) ||
      ("artist" in p && (p as any).artist?.toLowerCase().includes(artist.name.toLowerCase()))
  );

  return (
    <div className="min-h-screen bg-[#fbf5ee] text-[#1e232e]">
      <div className="mx-auto max-w-[1340px] px-4 py-8 sm:px-6 lg:px-8">
        <Breadcrumbs items={[{ label: "Our Artists", href: "/artists" }, { label: artist.name }]} />

        {/* Artist Profile Hero Banner */}
        <div className="mt-8 rounded-3xl border border-[#ece2d8] bg-[#fffcf8] p-8 sm:p-12 shadow-sm">
          <div className="grid gap-8 lg:grid-cols-[1.5fr_1fr] items-center">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-[#faece0] px-3 py-1 text-xs font-bold uppercase tracking-wider text-[#b55233]">
                  Resident Designer
                </span>
                <span className="text-xs text-[#7d8492]">📍 {artist.location}</span>
              </div>

              <h1 className="font-heading mt-3 text-3xl sm:text-5xl font-bold tracking-tight text-[#1a1f2c]">
                {artist.name}
              </h1>

              <blockquote className="mt-4 border-l-2 border-[#b55233] pl-4 font-heading text-base sm:text-lg italic text-[#4b5262]">
                &ldquo;{artist.quote}&rdquo;
              </blockquote>

              <p className="mt-4 text-sm sm:text-base leading-relaxed text-[#596070]">
                {artist.bio}
              </p>

              <div className="mt-6 flex flex-wrap gap-2">
                {artist.disciplines.map((d) => (
                  <span
                    key={d}
                    className="rounded-full bg-[#f4e8dc] px-3 py-1 text-xs font-bold uppercase tracking-wider text-[#795b45]"
                  >
                    {d}
                  </span>
                ))}
              </div>
            </div>

            <div className="relative mx-auto aspect-square w-full max-w-[340px] overflow-hidden rounded-2xl border border-[#e5dcd0] bg-white shadow-md">
              <Image src={artist.featuredImage} alt={artist.name} fill className="object-cover" />
            </div>
          </div>
        </div>

        {/* Artist's Designs Grid */}
        <div className="mt-14">
          <div className="border-b border-[#ece2d8] pb-4 flex items-baseline justify-between">
            <h2 className="font-heading text-2xl font-bold text-[#1a1f2c]">
              Designs by {artist.name}
            </h2>
            <span className="text-xs sm:text-sm text-[#79808f]">
              {artistProducts.length} {artistProducts.length === 1 ? "design" : "designs"}
            </span>
          </div>

          <div className="mt-8 grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 border-t border-l border-[#ece2d8]">
            {artistProducts.map((p) => (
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
