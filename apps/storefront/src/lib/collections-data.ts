export interface Collection {
  slug: string;
  title: string;
  subtitle: string;
  description: string;
  badge: string;
  bannerImage: string;
  productSlugs: string[];
}

export const COLLECTIONS_DATA: Collection[] = [
  {
    slug: "autumn-harvest",
    title: "The Autumn Harvest Collection",
    subtitle: "Warm spices, golden hues, and heartfelt Thanksgiving sentiments",
    description: "Gather around the table with warm-toned folk art, pumpkin pie showdowns, and gilded leaves designed to celebrate harvest gatherings and gratitude.",
    badge: "Trending Season",
    bannerImage: "/images/cards/thanksgiving-turkey.svg",
    productSlugs: [
      "feeling-grateful-for-you",
      "thanksgiving-turkey",
      "happy-thanksgiving-cheers",
      "pie-showdown",
      "wonderful-time-of-the-year",
      "thankful-for-you-wreath",
    ],
  },
  {
    slug: "pressed-botanicals",
    title: "Pressed Botanicals & Wildflowers",
    subtitle: "Hand-painted florals, eucalyptus boughs, and pressed garden flora",
    description: "Inspired by vintage herbariums and secret prairie gardens. Tender florals for birthdays, sympathies, and wedding announcements.",
    badge: "Artist Favorite",
    bannerImage: "/images/cards/birthday-botanical.svg",
    productSlugs: [
      "botanical-birthday-celebration",
      "soft-eucalyptus-sympathy",
      "botanical-arch-wedding-suite",
      "floating-glass-botanical-frame",
    ],
  },
  {
    slug: "artisan-desk-goods",
    title: "Artisan Desk Goods & Monograms",
    subtitle: "Personalised correspondence cards, pure beeswax, and solid brass",
    description: "Elevate your writing sanctuary. Every piece in this collection is created using traditional bookbinding, metal turning, and hot-foil press methods.",
    badge: "Heirloom Quality",
    bannerImage: "/images/gifts/stationery-box.svg",
    productSlugs: [
      "artisan-embossed-stationery-set",
      "monogrammed-vegetable-tanned-journal",
      "solid-brass-rollerball-pen",
      "pure-beeswax-taper-candle-pair",
    ],
  },
  {
    slug: "corporate-partnerships",
    title: "Executive Corporate Relations",
    subtitle: "Automated handwritten milestone greetings and custom foil business cards",
    description: "Trusted by founders and high-touch relationship managers. High-density cotton stock with automated scheduled fulfillment.",
    badge: "For Teams",
    bannerImage: "/images/business/cotton-cards.svg",
    productSlugs: [
      "custom-cotton-business-cards",
      "automated-employee-birthday-service",
      "executive-client-thank-you-cards",
      "premium-corporate-holiday-cards",
    ],
  },
];

export function getCollectionBySlug(slug: string): Collection | undefined {
  return COLLECTIONS_DATA.find((c) => c.slug === slug);
}
