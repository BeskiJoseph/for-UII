"use client";

import { useParams } from "next/navigation";
import type { Product } from "@magicalmails/configuration";
import { ProductForm } from "@/components/ProductForm";
import { PageTitle, Shell } from "@/components/Shell";
import { useLoad } from "@/components/useLoad";

export default function EditProduct() {
  const { id } = useParams<{ id: string }>();
  const { data } = useLoad<Product[]>("/admin/products");
  const product = data?.find((p) => p.id === id);
  return (
    <Shell admin>
      <PageTitle title="Edit card" />
      {!data && <p className="text-muted" role="status">Loading…</p>}
      {data && !product && <p role="alert">That card was not found.</p>}
      {product && <ProductForm key={product.id} product={product} />}
    </Shell>
  );
}
