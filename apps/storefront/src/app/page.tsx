import Link from "next/link";
import Image from "next/image";
import { brand } from "@magicalmails/configuration";
import { CardArt } from "@/components/CardArt";
import { Price } from "@/components/Price";
import { getLayouts, getProducts, getTemplates, PUBLIC_API } from "@/lib/api";
import { DUMMY_CARDS, DUMMY_GIFTS } from "@/lib/dummy-catalogue";
import { COLLECTIONS_DATA } from "@/lib/collections-data";
import { ARTISTS_DATA } from "@/lib/artists-data";
import { ProductCard } from "@/components/catalogue/ProductCard";

export const revalidate = 60;

export default async function HomePage() {
  const [products, templates, layouts] = await Promise.all([
    getProducts().catch(() => []),
    getTemplates().catch(() => []),
    getLayouts().catch(() => []),
  ]);

  const orderable = products.filter((p) => p.enabled);
  const byId = new Map(orderable.map((p) => [p.id, p]));

  const featured = layouts
    .flatMap((l) => {
      const p = byId.get(l.productId);
      const cover = p ? (p.panels.includes("front") ? "front" : p.panels[0]!) : null;
      return p && cover && l.backgroundFiles[cover] ? [{ l, p, cover }] : [];
    })
    .slice(0, 6);

  // Bestsellers & New Arrivals from dummy catalogue
  const bestsellers = DUMMY_CARDS.filter((c) => c.isBestseller).slice(0, 4);
  const newArrivals = DUMMY_CARDS.filter((c) => c.isNew || c.badge === "Trending").slice(0, 4);
  const featuredArtists = ARTISTS_DATA.slice(0, 3);
  const featuredCollections = COLLECTIONS_DATA.slice(0, 3);

  return (
    <div className="bg-[#fbf5ee] text-[#1e232e]">
      {/* 1. Main Hero Section */}
      <section className="mx-auto max-w-[1340px] px-4 pt-6 pb-12 sm:px-6 sm:pt-10 sm:pb-16 lg:pt-14 lg:pb-20">
        <div className="grid items-center gap-8 lg:grid-cols-[1.1fr_1.25fr] lg:gap-12 xl:gap-16">
          {/* Left Column: Text & CTAs */}
          <div className="max-w-xl">
            <p className="text-xs font-semibold tracking-[0.2em] text-[#556b57] uppercase sm:text-sm">
              Thoughtful mail, made personal
            </p>

            <h1 className="font-heading mt-3.5 text-4xl font-bold leading-[1.12] tracking-tight text-[#1a1f2c] sm:mt-5 sm:text-5xl md:text-6xl lg:text-[4.2rem]">
              Make every message feel special.
            </h1>

            <p className="mt-4 text-base leading-relaxed text-[#565c69] sm:mt-5 sm:text-lg sm:leading-relaxed">
              Personalise beautiful cards and thoughtful gifts in minutes, and have them printed on heavy artisan paper and delivered directly for you.
            </p>

            <div className="mt-7 flex flex-wrap items-center gap-3.5 sm:mt-9 sm:gap-4">
              <Link
                href="/cards"
                className="inline-flex items-center justify-center rounded-full bg-[#b55233] px-7 py-3 text-base font-semibold text-white shadow-xs transition-transform hover:bg-[#9e4327] hover:scale-[1.02] active:scale-[0.98]"
              >
                Start designing
              </Link>
              <Link
                href="/cards"
                className="inline-flex items-center justify-center rounded-full border border-[#242935] bg-transparent px-7 py-3 text-base font-semibold text-[#1e232e] transition-colors hover:bg-black/5 hover:scale-[1.02] active:scale-[0.98]"
              >
                Explore cards
              </Link>
            </div>
          </div>

          {/* Right Column: Hero Art Composition */}
          <div className="relative mx-auto flex w-full max-w-2xl items-center justify-center">
            <div className="relative aspect-[16/10] w-full overflow-hidden rounded-2xl sm:rounded-3xl">
              <Image
                src="/images/hero-cards-gift.png"
                alt="Magical Mails personalised cards, sealed envelopes, and thoughtful gifts"
                fill
                priority
                className="object-contain object-center"
                sizes="(max-width: 768px) 100vw, (max-width: 1200px) 55vw, 700px"
              />
            </div>
          </div>
        </div>
      </section>

      {/* 2. Top Three Category Cards */}
      <section className="mx-auto max-w-[1340px] px-4 pb-16 sm:px-6 sm:pb-20">
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 sm:gap-6">
          {/* Card 1: Cards */}
          <Link
            href="/cards"
            className="group relative flex h-full items-center justify-between overflow-hidden rounded-2xl border border-[#ebe2d7] bg-[#fffaf5] p-6 shadow-xs transition-all hover:border-[#d9cbbe] hover:shadow-md"
          >
            <div className="flex max-w-[55%] flex-col justify-between py-1">
              <div>
                <h3 className="font-heading text-2xl font-bold tracking-tight text-[#1a1f2c]">
                  Cards
                </h3>
                <p className="mt-1.5 text-sm text-[#5f6574]">
                  Greeting cards for holidays, birthdays, and everyday moments.
                </p>
              </div>
              <div className="mt-5 flex h-9 w-9 items-center justify-center rounded-full bg-[#f4e8dc] text-[#1e232e] transition-transform group-hover:translate-x-1 group-hover:bg-[#ebdcce]">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <line x1="5" y1="12" x2="19" y2="12" />
                  <polyline points="12 5 19 12 12 19" />
                </svg>
              </div>
            </div>
            <div className="relative h-28 w-32 shrink-0 sm:h-32 sm:w-36">
              <Image
                src="/images/cat-cards.png"
                alt="Personalised greeting cards"
                fill
                className="object-contain object-right"
                sizes="150px"
              />
            </div>
          </Link>

          {/* Card 2: Gifts */}
          <Link
            href="/gifts"
            className="group relative flex h-full items-center justify-between overflow-hidden rounded-2xl border border-[#ebe2d7] bg-[#fffaf5] p-6 shadow-xs transition-all hover:border-[#d9cbbe] hover:shadow-md"
          >
            <div className="flex max-w-[55%] flex-col justify-between py-1">
              <div>
                <h3 className="font-heading text-2xl font-bold tracking-tight text-[#1a1f2c]">
                  Gifts
                </h3>
                <p className="mt-1.5 text-sm text-[#5f6574]">
                  Thoughtful keepsakes and artisan stationery sets.
                </p>
              </div>
              <div className="mt-5 flex h-9 w-9 items-center justify-center rounded-full bg-[#f4e8dc] text-[#1e232e] transition-transform group-hover:translate-x-1 group-hover:bg-[#ebdcce]">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <line x1="5" y1="12" x2="19" y2="12" />
                  <polyline points="12 5 19 12 12 19" />
                </svg>
              </div>
            </div>
            <div className="relative h-28 w-32 shrink-0 sm:h-32 sm:w-36">
              <Image
                src="/images/cat-gifts.png"
                alt="Personalised gifts and packaging"
                fill
                className="object-contain object-right"
                sizes="150px"
              />
            </div>
          </Link>

          {/* Card 3: Business */}
          <Link
            href="/business"
            className="group relative flex h-full items-center justify-between overflow-hidden rounded-2xl border border-[#ebe2d7] bg-[#fffaf5] p-6 shadow-xs transition-all hover:border-[#d9cbbe] hover:shadow-md sm:col-span-2 lg:col-span-1"
          >
            <div className="flex max-w-[55%] flex-col justify-between py-1">
              <div>
                <h3 className="font-heading text-2xl font-bold tracking-tight text-[#1a1f2c]">
                  Business
                </h3>
                <p className="mt-1.5 text-sm text-[#5f6574]">
                  Custom cards, automated mailings, and corporate gifts.
                </p>
              </div>
              <div className="mt-5 flex h-9 w-9 items-center justify-center rounded-full bg-[#f4e8dc] text-[#1e232e] transition-transform group-hover:translate-x-1 group-hover:bg-[#ebdcce]">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <line x1="5" y1="12" x2="19" y2="12" />
                  <polyline points="12 5 19 12 12 19" />
                </svg>
              </div>
            </div>
            <div className="relative h-28 w-36 shrink-0 sm:h-32 sm:w-40">
              <Image
                src="/images/cat-business.png"
                alt="Corporate cards and business stationery"
                fill
                className="object-contain object-right"
                sizes="160px"
              />
            </div>
          </Link>
        </div>
      </section>

      {/* 3. Popular Curated Collections */}
      <section className="mx-auto max-w-[1340px] px-4 pb-16 sm:px-6 sm:pb-20">
        <div className="flex items-end justify-between gap-4">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-[#b55233]">
              Curated Series
            </span>
            <h2 className="font-heading mt-1 text-3xl font-bold tracking-tight text-[#1a1f2c] sm:text-4xl">
              Popular Collections
            </h2>
            <p className="mt-1.5 text-sm sm:text-base text-[#5f6574]">
              Themed suites handpicked by our art directors.
            </p>
          </div>
          <Link
            href="/collections"
            className="text-sm font-semibold text-[#b55233] underline-offset-4 hover:underline"
          >
            Explore all collections &rarr;
          </Link>
        </div>

        <div className="mt-8 grid gap-6 md:grid-cols-3">
          {featuredCollections.map((col) => (
            <Link
              key={col.slug}
              href={`/collections/${col.slug}`}
              className="group flex flex-col justify-between overflow-hidden rounded-2xl border border-[#ece2d8] bg-[#fffcf8] p-6 shadow-xs transition-all hover:border-[#d4c3b0] hover:shadow-md"
            >
              <div>
                <span className="inline-block rounded-full bg-[#f4ebd0] px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[#7a5b15]">
                  {col.badge}
                </span>
                <h3 className="font-heading mt-3 text-xl font-bold text-[#1a1f2c] group-hover:text-[#b55233] transition-colors">
                  {col.title}
                </h3>
                <p className="mt-1.5 text-xs sm:text-sm text-[#666e7d] leading-relaxed">
                  {col.subtitle}
                </p>
              </div>

              <div className="mt-6 flex items-center justify-between border-t border-[#ece2d8] pt-4">
                <span className="text-xs font-semibold text-[#8c93a0]">
                  {col.productSlugs.length} designs in collection
                </span>
                <span className="text-xs font-bold text-[#b55233] group-hover:translate-x-1 transition-transform">
                  View collection &rarr;
                </span>
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* 4. Best Sellers Showcase */}
      <section className="mx-auto max-w-[1340px] px-4 pb-16 sm:px-6 sm:pb-20">
        <div className="flex items-end justify-between gap-4">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-[#b55233]">
              Customer Favorites
            </span>
            <h2 className="font-heading mt-1 text-3xl font-bold tracking-tight text-[#1a1f2c] sm:text-4xl">
              Best Sellers
            </h2>
            <p className="mt-1.5 text-sm sm:text-base text-[#5f6574]">
              Our most celebrated designs, loved and mailed across the country.
            </p>
          </div>
          <Link
            href="/bestsellers"
            className="text-sm font-semibold text-[#b55233] underline-offset-4 hover:underline"
          >
            See all best sellers &rarr;
          </Link>
        </div>

        <div className="mt-8 grid grid-cols-2 md:grid-cols-4 border-t border-l border-[#ece2d8]">
          {bestsellers.map((card) => (
            <div key={card.id} className="border-r border-b border-[#ece2d8] bg-[#fffcf8]">
              <ProductCard product={card} />
            </div>
          ))}
        </div>
      </section>

      {/* 5. Promotional Callout Banner */}
      <section className="mx-auto max-w-[1340px] px-4 pb-16 sm:px-6 sm:pb-20">
        <div className="relative overflow-hidden rounded-3xl bg-[#1e232e] px-6 py-12 text-white sm:px-12 sm:py-16 md:px-16">
          <div className="relative z-10 max-w-xl">
            <span className="rounded-full bg-[#b55233] px-3 py-1 text-xs font-bold uppercase tracking-wider text-white">
              White-glove mailing
            </span>
            <h2 className="font-heading mt-4 text-3xl font-bold tracking-tight sm:text-4xl md:text-5xl leading-tight">
              We write, stamp, and mail your cards for you.
            </h2>
            <p className="mt-4 text-sm sm:text-base leading-relaxed text-[#c2c8d4]">
              No stamps to buy, no trips to the post office. Pick your design, type your heartfelt message, and we print on 100% recycled luxury cotton paper and post it directly to your recipient.
            </p>
            <div className="mt-8 flex flex-wrap gap-4">
              <Link
                href="/cards"
                className="rounded-full bg-white px-7 py-3 text-sm font-bold text-[#1e232e] shadow-sm transition-transform hover:bg-[#f6eee3] active:scale-95"
              >
                Send a Card Today
              </Link>
              <Link
                href="/how-it-works"
                className="rounded-full border border-white/40 bg-transparent px-7 py-3 text-sm font-bold text-white transition-colors hover:bg-white/10"
              >
                Learn How It Works
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* 6. New Arrivals */}
      <section className="mx-auto max-w-[1340px] px-4 pb-16 sm:px-6 sm:pb-20">
        <div className="flex items-end justify-between gap-4">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-[#b55233]">
              Just Released
            </span>
            <h2 className="font-heading mt-1 text-3xl font-bold tracking-tight text-[#1a1f2c] sm:text-4xl">
              New Arrivals
            </h2>
            <p className="mt-1.5 text-sm sm:text-base text-[#5f6574]">
              Fresh autumn palettes, festive holiday greetings, and milestone celebrations.
            </p>
          </div>
          <Link
            href="/new-arrivals"
            className="text-sm font-semibold text-[#b55233] underline-offset-4 hover:underline"
          >
            See all new arrivals &rarr;
          </Link>
        </div>

        <div className="mt-8 grid grid-cols-2 md:grid-cols-4 border-t border-l border-[#ece2d8]">
          {newArrivals.map((card) => (
            <div key={card.id} className="border-r border-b border-[#ece2d8] bg-[#fffcf8]">
              <ProductCard product={card} />
            </div>
          ))}
        </div>
      </section>

      {/* 7. Featured Artists Showcase */}
      <section className="mx-auto max-w-[1340px] px-4 pb-20 sm:px-6 sm:pb-24">
        <div className="flex items-end justify-between gap-4">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-[#b55233]">
              The Creators
            </span>
            <h2 className="font-heading mt-1 text-3xl font-bold tracking-tight text-[#1a1f2c] sm:text-4xl">
              Featured Artists
            </h2>
            <p className="mt-1.5 text-sm sm:text-base text-[#5f6574]">
              Every card directly supports independent illustrators and typographers.
            </p>
          </div>
          <Link
            href="/artists"
            className="text-sm font-semibold text-[#b55233] underline-offset-4 hover:underline"
          >
            Meet all artists &rarr;
          </Link>
        </div>

        <div className="mt-8 grid gap-6 md:grid-cols-3">
          {featuredArtists.map((artist) => (
            <Link
              key={artist.slug}
              href={`/artists/${artist.slug}`}
              className="group flex flex-col justify-between rounded-2xl border border-[#ece2d8] bg-[#fffcf8] p-6 shadow-xs transition-all hover:border-[#d4c3b0] hover:shadow-md"
            >
              <div>
                <div className="flex items-center gap-3">
                  <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#f4e8dc] font-heading text-lg font-bold text-[#b55233]">
                    {artist.name.charAt(0)}
                  </div>
                  <div>
                    <h3 className="font-heading text-lg font-bold text-[#1a1f2c] group-hover:text-[#b55233] transition-colors">
                      {artist.name}
                    </h3>
                    <p className="text-xs text-[#7d8492]">{artist.location}</p>
                  </div>
                </div>

                <p className="mt-4 text-xs sm:text-sm text-[#5d6371] leading-relaxed line-clamp-3">
                  &ldquo;{artist.quote}&rdquo;
                </p>

                <div className="mt-4 flex flex-wrap gap-1.5">
                  {artist.disciplines.map((d) => (
                    <span
                      key={d}
                      className="rounded-full bg-[#f4ece3] px-2.5 py-0.5 text-[10px] font-medium text-[#4b5260]"
                    >
                      {d}
                    </span>
                  ))}
                </div>
              </div>

              <div className="mt-6 border-t border-[#ece2d8] pt-4 text-xs font-bold text-[#b55233] group-hover:translate-x-1 transition-transform">
                View portfolio &rarr;
              </div>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
