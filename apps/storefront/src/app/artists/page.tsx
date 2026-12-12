import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import { Breadcrumbs } from "@/components/catalogue/Breadcrumbs";
import { ARTISTS_DATA } from "@/lib/artists-data";

export const metadata: Metadata = {
  title: "Our Independent Artists | Magical Mails",
  description: "Meet the independent illustrators, calligraphers, and printmakers behind Magical Mails.",
};

export default function ArtistsPage() {
  return (
    <div className="min-h-screen bg-[#fbf5ee] text-[#1e232e]">
      <div className="mx-auto max-w-[1340px] px-4 py-8 sm:px-6 lg:px-8">
        <Breadcrumbs items={[{ label: "Our Artists" }]} />

        {/* Hero */}
        <div className="mt-6 max-w-3xl border-b border-[#ece2d8] pb-8">
          <p className="text-xs font-bold uppercase tracking-widest text-[#556b57]">
            Independent Creativity
          </p>
          <h1 className="font-heading mt-2 text-3xl sm:text-5xl font-bold tracking-tight text-[#1a1f2c]">
            Meet the Makers Behind Magical Mails
          </h1>
          <p className="mt-3 text-base sm:text-lg leading-relaxed text-[#565d6c]">
            Every greeting card, stationery suite, and packaging detail begins as an original illustration or hand-carved block by independent artists across the globe.
          </p>
        </div>

        {/* Artists Roster Grid */}
        <div className="mt-10 grid gap-8 sm:grid-cols-2 lg:grid-cols-3">
          {ARTISTS_DATA.map((artist) => (
            <div
              key={artist.slug}
              className="group flex flex-col justify-between rounded-3xl border border-[#ece2d8] bg-[#fffcf8] p-6 shadow-xs transition-all hover:border-[#d9cbbe] hover:shadow-md"
            >
              <div>
                <div className="relative aspect-[4/3] w-full overflow-hidden rounded-2xl border border-[#e5dcce] bg-white">
                  <Image
                    src={artist.featuredImage}
                    alt={artist.name}
                    fill
                    className="object-cover transition-transform duration-300 group-hover:scale-105"
                  />
                </div>

                <div className="mt-5">
                  <div className="flex items-baseline justify-between gap-2">
                    <h2 className="font-heading text-xl font-bold text-[#1e232e] group-hover:text-[#b55233] transition-colors">
                      {artist.name}
                    </h2>
                    <span className="text-xs font-semibold text-[#8a919f]">
                      {artist.location}
                    </span>
                  </div>

                  <p className="mt-2 text-xs sm:text-sm leading-relaxed text-[#5f6674] line-clamp-3">
                    {artist.bio}
                  </p>

                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {artist.disciplines.map((d) => (
                      <span
                        key={d}
                        className="rounded-full bg-[#f4e8dc] px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#795b45]"
                      >
                        {d}
                      </span>
                    ))}
                  </div>
                </div>
              </div>

              <div className="mt-6 pt-4 border-t border-[#ece2d8]">
                <Link
                  href={`/artists/${artist.slug}`}
                  className="flex items-center justify-between text-xs sm:text-sm font-bold text-[#1e232e] group-hover:text-[#b55233]"
                >
                  <span>View Artist Collection</span>
                  <span>→</span>
                </Link>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
