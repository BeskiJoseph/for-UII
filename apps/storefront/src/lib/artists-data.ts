export interface Artist {
  slug: string;
  name: string;
  location: string;
  avatar: string;
  bio: string;
  quote: string;
  disciplines: string[];
  portfolioSlugs: string[];
  featuredImage: string;
}

export const ARTISTS_DATA: Artist[] = [
  {
    slug: "ellen-schlegelmilch",
    name: "Ellen Schlegelmilch",
    location: "Portland, Oregon",
    avatar: "/images/hero-display.png",
    bio: "Ellen is a typographer and printmaker known for playful, pastel-toned lettering and tender everyday sentiments. Her work celebrates human warmth through soft gradients and joyful rhythm.",
    quote: "Words carry emotion, but the shape of the letters gives them their voice.",
    disciplines: ["Hand-Lettering", "Color Harmony", "Letterpress"],
    portfolioSlugs: ["feeling-grateful-for-you", "linen-calligraphy-thank-you"],
    featuredImage: "/images/cards/grateful-for-you.svg",
  },
  {
    slug: "caitlin-keegan",
    name: "Caitlin Keegan",
    location: "Brooklyn, New York",
    avatar: "/images/cat-cards.png",
    bio: "Caitlin is a bestselling illustrator whose intricate folk-art motifs and botanical animal portraits have charmed collectors worldwide. She blends vintage European pattern traditions with modern whimsy.",
    quote: "I love uncovering folklore in the natural world and translating it into paper keepsakes.",
    disciplines: ["Folk Illustration", "Botanicals", "Linocut Print"],
    portfolioSlugs: ["thanksgiving-turkey", "warm-sunburst-thinking-of-you"],
    featuredImage: "/images/cards/thanksgiving-turkey.svg",
  },
  {
    slug: "the-london-studio",
    name: "The London Studio",
    location: "Shoreditch, London",
    avatar: "/images/cat-gifts.png",
    bio: "Founded by a collective of Central Saint Martins illustrators, The London Studio creates vibrant celebration cards full of fizz, party atmosphere, and graphic punch.",
    quote: "Life's celebrations are meant to be clinked, toasted, and cheered in bright color.",
    disciplines: ["Editorial Illustration", "Festive Art", "Party Goods"],
    portfolioSlugs: ["happy-thanksgiving-cheers"],
    featuredImage: "/images/cards/happy-thanksgiving-cheers.svg",
  },
  {
    slug: "paper-raven-co",
    name: "Paper Raven Co.",
    location: "Atlanta, Georgia",
    avatar: "/images/hero-display.png",
    bio: "Created by artist Erin Kendal, Paper Raven Co. delivers cheeky humor, culinary nostalgia, and lighthearted holiday cards that evoke instant laughter around the holiday table.",
    quote: "Good cards should either make you cry happy tears or snort into your coffee.",
    disciplines: ["Humorous Illustration", "Lettering", "Pattern Design"],
    portfolioSlugs: ["pie-showdown"],
    featuredImage: "/images/cards/pie-showdown.svg",
  },
  {
    slug: "fox-and-velvet",
    name: "Fox & Velvet",
    location: "Melbourne, Australia",
    avatar: "/images/cat-cards.png",
    bio: "A nomadic artist duo combining retro mid-century curves with cozy autumnal warmth. Their palette draws inspiration from Australian woodlands and European vintage cafes.",
    quote: "Every season holds its own cozy secret waiting to be put onto cotton paper.",
    disciplines: ["Mid-Century Retro", "Watercolor Gouache", "Cozy Art"],
    portfolioSlugs: ["wonderful-time-of-the-year"],
    featuredImage: "/images/cards/wonderful-time.svg",
  },
  {
    slug: "studio-nocturne",
    name: "Studio Nocturne",
    location: "Edinburgh, Scotland",
    avatar: "/images/cat-gifts.png",
    bio: "Known for moody botanical illustrations and delicate gold foil pressed details. Studio Nocturne specializes in heartfelt sympathy and organic wildflower tributes.",
    quote: "Quiet moments deserve the softest touch and deepest care.",
    disciplines: ["Foil Embossing", "Botanical Studies", "Fine Stationery"],
    portfolioSlugs: ["botanical-birthday-celebration", "soft-eucalyptus-sympathy"],
    featuredImage: "/images/cards/birthday-botanical.svg",
  },
  {
    slug: "belle-lettering",
    name: "Belle Lettering",
    location: "Charleston, South Carolina",
    avatar: "/images/hero-display.png",
    bio: "Bespoke wedding and celebration stationer specializing in architectural arches, luxury deckled edges, and hand-dipped calligraphy.",
    quote: "A wedding invitation is the very first glimpse of an unforgettable day.",
    disciplines: ["Wedding Suites", "Engraving", "Monogram Heraldry"],
    portfolioSlugs: ["botanical-arch-wedding-suite", "thankful-for-you-wreath"],
    featuredImage: "/images/cards/wedding-arch.svg",
  },
];

export function getArtistBySlug(slug: string): Artist | undefined {
  return ARTISTS_DATA.find((a) => a.slug === slug);
}
