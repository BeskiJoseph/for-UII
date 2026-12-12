/**
 * SAMPLE brand. Replace the values here and re-seed; no component hard-codes the name or colours
 * (components use the CSS variables defined in apps/storefront/src/app/globals.css).
 */
export const brand = {
  name: "Magical Mails",
  tagline: "Cards made by you, printed and posted.",
  heroTitle: "Design a card that sounds like you.",
  heroSub: "Pick a size, make it yours in minutes, and we print and post it.",
  supportEmail: "hello@magicalmails.example",
  sample: true,
} as const;

/** The shop sells worldwide in a single currency: US dollars. */
export type Market = "US";

export const markets: Record<
  Market,
  { label: string; currency: "USD"; locale: string; countryName: string }
> = {
  US: { label: "USD", currency: "USD", locale: "en-US", countryName: "worldwide" },
};
