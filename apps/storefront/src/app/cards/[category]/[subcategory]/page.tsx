import type { Metadata } from "next";
import { Suspense } from "react";
import { ProductListingPage } from "@/components/catalogue/ProductListingPage";
import { CATEGORY_METADATA } from "@/lib/dummy-catalogue";

type Props = {
  params: Promise<{ category: string; subcategory: string }>;
};

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { category, subcategory } = await params;
  const metaKey = `cards/${category}/${subcategory}`;
  const catMeta = CATEGORY_METADATA[metaKey];

  if (catMeta) {
    return {
      title: `${catMeta.title} | Magical Mails`,
      description: catMeta.description,
    };
  }

  const subLabel = subcategory
    .split("-")
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");

  return {
    title: `${subLabel} Cards | Magical Mails`,
    description: `Personalised ${subLabel} greeting cards, printed and delivered.`,
  };
}

export default async function CardSubcategoryPage({ params }: Props) {
  const { category, subcategory } = await params;

  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#fbf5ee] p-8 text-center text-sm text-[#737a88]">
          Loading designs...
        </div>
      }
    >
      <ProductListingPage
        section="cards"
        categorySlug={category}
        subcategorySlug={subcategory}
      />
    </Suspense>
  );
}
