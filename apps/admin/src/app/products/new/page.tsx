"use client";

import { ProductForm } from "@/components/ProductForm";
import { PageTitle, Shell } from "@/components/Shell";

export default function NewProduct() {
  return (
    <Shell admin>
      <PageTitle title="Add a card" />
      <ProductForm />
    </Shell>
  );
}
