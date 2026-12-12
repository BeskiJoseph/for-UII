import type { Metadata } from "next";
import { Suspense } from "react";
import { ProductListingPage } from "@/components/catalogue/ProductListingPage";
import { CATEGORY_METADATA } from "@/lib/dummy-catalogue";

type Props = {
  params: Promise<{ category: string }>;
};

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { category } = await params;
  const metaKey = `business/${category}`;
  const catMeta = CATEGORY_METADATA[metaKey];

  if (catMeta) {
    return {
      title: `${catMeta.title} | Magical Mails for Business`,
      description: catMeta.description,
    };
  }

  const catLabel = category
    .split("-")
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");

  return {
    title: `${catLabel} | Magical Mails for Business`,
    description: `Professional ${catLabel} for companies, teams, and high-value client relationships.`,
  };
}

export default async function BusinessCategoryPage({ params }: Props) {
  const { category } = await params;

  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#fbf5ee] p-8 text-center text-sm text-[#737a88]">
          Loading business solutions...
        </div>
      }
    >
      <ProductListingPage section="business" categorySlug={category} />
    </Suspense>
  );
}
