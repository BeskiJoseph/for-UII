import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ProductDetailsPage } from "@/components/catalogue/ProductDetailsPage";
import { getProductBySlug } from "@/lib/dummy-catalogue";

type Props = {
  params: Promise<{ slug: string }>;
};

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const product = getProductBySlug(slug);

  if (!product) {
    return { title: "Product Not Found | Magical Mails" };
  }

  return {
    title: `${product.title} | Magical Mails`,
    description: product.description,
  };
}

export default async function SingleProductPage({ params }: Props) {
  const { slug } = await params;
  const product = getProductBySlug(slug);

  if (!product) {
    notFound();
  }

  return <ProductDetailsPage product={product} />;
}
