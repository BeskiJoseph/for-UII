import type { Market } from "./brand";

/** Money is always integer minor units (cents) plus a currency. Single currency: USD. */
export type Money = { amount: number; currency: "USD" };

export type PanelId = "front" | "back" | "outside-back" | "inside-left" | "inside-right";

export type Product = {
  id: string;
  slug: string;
  name: string;
  blurb: string;
  /** Flat sheet size in mm (width x height). */
  flatMm: { w: number; h: number };
  /** Folded size in mm, or null when the card is flat. */
  foldedMm: { w: number; h: number } | null;
  panels: PanelId[];
  bleedMm: number;
  safeMm: number;
  papers: string[];
  finishes: string[];
  prices: Record<Market, Money>;
  /** Customers may download their own files after paying. Off unless the admin turns it on. */
  allowDownload?: boolean;
  /** Orderable only when a site with a suitable printer exists (see design.md section 18). */
  enabled: boolean;
  disabledReason?: string;
  sample: boolean;
};

const usd = (dollars: number): Money => ({ amount: Math.round(dollars * 100), currency: "USD" });

export const products: Product[] = [
  {
    id: "prod-flat-5x7",
    slug: "classic-flat-5x7",
    name: "Classic Flat Card 5×7 in",
    blurb: "The everyday greeting card. Two printed sides, ready for a message.",
    flatMm: { w: 127, h: 177.8 },
    foldedMm: null,
    panels: ["front", "back"],
    bleedMm: 3,
    safeMm: 5,
    papers: ["300 gsm matte", "350 gsm silk"],
    finishes: ["Matte", "Silk"],
    prices: { US: usd(6.99) },
    enabled: true,
    sample: true,
  },
  {
    id: "prod-folded-a6",
    slug: "folded-a6",
    name: "Folded Card A6",
    blurb: "A compact folded card with space inside for a longer note.",
    flatMm: { w: 210, h: 148 },
    foldedMm: { w: 105, h: 148 },
    panels: ["outside-back", "front", "inside-left", "inside-right"],
    bleedMm: 3,
    safeMm: 5,
    papers: ["300 gsm matte"],
    finishes: ["Matte"],
    prices: { US: usd(5.99) },
    enabled: true,
    sample: true,
  },
  {
    id: "prod-folded-a5",
    slug: "folded-a5",
    name: "Folded Card A5",
    blurb: "A generous folded card with a large canvas for photos and artwork.",
    flatMm: { w: 297, h: 210 },
    foldedMm: { w: 148.5, h: 210 },
    panels: ["outside-back", "front", "inside-left", "inside-right"],
    bleedMm: 3,
    safeMm: 5,
    papers: ["300 gsm matte", "350 gsm silk"],
    finishes: ["Matte", "Silk"],
    prices: { US: usd(8.99) },
    enabled: false,
    disabledReason:
      "Needs a sheet of at least 303 × 216 mm. Enabled once a printer or partner supports A3.",
    sample: true,
  },
  {
    id: "prod-postcard-4x6",
    slug: "postcard-4x6",
    name: "Postcard 4×6 in",
    blurb: "A sturdy postcard for travel notes, invitations and quick hellos.",
    flatMm: { w: 101.6, h: 152.4 },
    foldedMm: null,
    panels: ["front", "back"],
    bleedMm: 3,
    safeMm: 4,
    papers: ["350 gsm silk"],
    finishes: ["Silk"],
    prices: { US: usd(3.99) },
    enabled: true,
    sample: true,
  },
];

export type Template = {
  id: string;
  slug: string;
  name: string;
  occasion: string;
  markets: Market[];
  /** Two-colour preview used by the sample artwork until real template art exists. */
  colors: { bg: string; fg: string; accent: string };
  headline: string;
  /** Present when read from the API; admins can hide a template. */
  enabled?: boolean;
  sample: boolean;
};

const both: Market[] = ["US"];

export const templates: Template[] = [
  { id: "tpl-bday-confetti", slug: "birthday-confetti", name: "Birthday – Confetti", occasion: "Birthday", markets: both, colors: { bg: "#FBE9C8", fg: "#1F2430", accent: "#B24A33" }, headline: "Happy Birthday!", sample: true },
  { id: "tpl-bday-minimal", slug: "birthday-minimal-type", name: "Birthday – Minimal Type", occasion: "Birthday", markets: both, colors: { bg: "#FBF7F1", fg: "#1F2430", accent: "#4F6F5C" }, headline: "Another great year.", sample: true },
  { id: "tpl-anniv-botanical", slug: "anniversary-botanical", name: "Anniversary – Botanical", occasion: "Anniversary", markets: both, colors: { bg: "#DDE8DF", fg: "#24352B", accent: "#4F6F5C" }, headline: "Here's to us.", sample: true },
  { id: "tpl-thanks-hand", slug: "thank-you-handwritten", name: "Thank You – Handwritten", occasion: "Thank you", markets: both, colors: { bg: "#FFFFFF", fg: "#1F2430", accent: "#B24A33" }, headline: "Thank you", sample: true },
  { id: "tpl-congrats-gold", slug: "congratulations-gold-lines", name: "Congratulations – Gold Lines", occasion: "Congratulations", markets: both, colors: { bg: "#1F2430", fg: "#FBF7F1", accent: "#E9A93B" }, headline: "Congratulations!", sample: true },
  { id: "tpl-baby-pastel", slug: "new-baby-soft-pastels", name: "New Baby – Soft Pastels", occasion: "New baby", markets: both, colors: { bg: "#F6E3E0", fg: "#3A2A2A", accent: "#9DB7A5" }, headline: "Welcome, little one.", sample: true },
  { id: "tpl-wedding-frame", slug: "wedding-classic-frame", name: "Wedding – Classic Frame", occasion: "Wedding", markets: both, colors: { bg: "#FBF7F1", fg: "#1F2430", accent: "#B28A3C" }, headline: "Together forever", sample: true },
  { id: "tpl-diwali-diya", slug: "diwali-diya-glow", name: "Diwali – Diya Glow", occasion: "Diwali", markets: ["US"], colors: { bg: "#2B1A3D", fg: "#FFF3D6", accent: "#E9A93B" }, headline: "Happy Diwali", sample: true },
  { id: "tpl-rakhi-bloom", slug: "raksha-bandhan-thread-bloom", name: "Raksha Bandhan – Thread & Bloom", occasion: "Raksha Bandhan", markets: ["US"], colors: { bg: "#FDE9E0", fg: "#4A1F17", accent: "#B24A33" }, headline: "Happy Raksha Bandhan", sample: true },
  { id: "tpl-eid-crescent", slug: "eid-mubarak-crescent", name: "Eid Mubarak – Crescent", occasion: "Eid", markets: both, colors: { bg: "#17352E", fg: "#F4EBD0", accent: "#E9A93B" }, headline: "Eid Mubarak", sample: true },
  { id: "tpl-holiday-snow", slug: "holiday-greetings-snowfall", name: "Holiday Greetings – Snowfall", occasion: "Holidays", markets: ["US"], colors: { bg: "#E8EFF6", fg: "#16283D", accent: "#1D5FA8" }, headline: "Season's Greetings", sample: true },
  { id: "tpl-canada-maple", slug: "canada-day-maple-leaf", name: "Canada Day – Maple Leaf", occasion: "Canada Day", markets: ["US"], colors: { bg: "#FFFFFF", fg: "#1F2430", accent: "#C8281E" }, headline: "Happy Canada Day", sample: true },
];

export const occasions = Array.from(new Set(templates.map((t) => t.occasion)));

export function getProduct(slug: string): Product | undefined {
  return products.find((p) => p.slug === slug);
}

export function getTemplate(slug: string): Template | undefined {
  return templates.find((t) => t.slug === slug);
}

export type Region = {
  id: string;
  type: "text" | "image";
  /** Position and size in design px (4px per mm), top-left origin — matches panelSpecs(). */
  x: number;
  y: number;
  width: number;
  height: number;
  label: string;
  maxChars?: number;
  defaultFontFamily?: string;
  defaultFontSize?: number;
  lineHeight?: number;
  charSpacing?: number;
  defaultColor?: string;
  aspectLock?: boolean;
  /** Text alignment inside the box (text areas only). */
  align?: "left" | "center" | "right";
  /** Bold / italic defaults for text areas. */
  defaultBold?: boolean;
  defaultItalic?: boolean;
};

export type Layout = {
  id: string;
  productId: string;
  name: string;
  /** Occasion/category for grouping on the storefront (e.g. "Birthday"). */
  category?: string | null;
  /** Short description shown to customers. */
  description?: string | null;
  /** True when the designer uploaded a cover/showcase image (served from /layouts/:id/cover). */
  hasCover?: boolean;
  /** { panelId: url-friendly key; the storefront/admin fetch art via the preview endpoint, not this key directly } */
  backgroundFiles: Record<string, string>;
  regions: Record<string, Region[]>;
  /** Selling price per card, set by the admin. Null until priced. */
  price?: Record<Market, Money> | null;
  enabled: boolean;
  sortOrder: number;
  sample: boolean;
};

export function formatMoney(m: Money, locale: string): string {
  return new Intl.NumberFormat(locale, { style: "currency", currency: m.currency }).format(m.amount / 100);
}
