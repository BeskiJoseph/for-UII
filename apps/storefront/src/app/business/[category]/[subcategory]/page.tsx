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
  const metaKey = `business/${category}/${subcategory}`;
  const catMeta = CATEGORY_METADATA[metaKey];

  if (catMeta) {
    return {
      title: `${catMeta.title} | Magical Mails for Business`,
      description: catMeta.description,
    };
  }

  const subLabel = subcategory
    .split("-")
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");

  return {
    title: `${subLabel} | Magical Mails for Business`,
    description: `Order custom ${subLabel} in bulk with automated scheduled mailing.`,
  };
}

export default async function BusinessSubcategoryPage({ params }: Props) {
  const { category, subcategory } = await params;

  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#fbf5ee] p-8 text-center text-sm text-[#737a88]">
          Loading business solutions...
        </div>
      }
    >
      <ProductListingPage
        section="business"
        categorySlug={category}
        subcategorySlug={subcategory}
      />
    </Suspense>
  );
}
