import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { EditorLoader, LayoutEditorLoader } from "@/components/editor/EditorLoader";
import { getLayout, getProduct, getTemplate } from "@/lib/api";

type Props = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ template?: string; draft?: string; layout?: string }>;
};

export const metadata: Metadata = { title: "Design studio", robots: { index: false } };
export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function DesignPage({ params, searchParams }: Props) {
  const { slug } = await params;
  const { template, draft, layout } = await searchParams;
  const product = await getProduct(slug);
  if (!product || !product.enabled) notFound();

  // A designer's finished card: the customer fills in only the boxes the designer marked.
  if (layout) {
    const found = UUID.test(layout) ? await getLayout(layout) : null;
    if (!found || !found.enabled || found.productId !== product.id) notFound();
    return <LayoutEditorLoader product={product} layout={found} />;
  }

  const templateSlug = template && /^[a-z0-9-]{1,60}$/.test(template) ? template : "blank";
  const tpl = templateSlug === "blank" ? null : await getTemplate(templateSlug);

  return (
    <EditorLoader
      product={product}
      template={tpl}
      templateSlug={tpl ? templateSlug : "blank"}
      draftId={draft && UUID.test(draft) ? draft : undefined}
    />
  );
}
