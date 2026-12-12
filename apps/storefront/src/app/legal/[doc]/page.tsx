import { notFound } from "next/navigation";

const DOCS: Record<string, { title: string; body: string }> = {
  shipping: { title: "Shipping", body: "We deliver within India and within Canada. Delivery estimates and charges are shown at checkout." },
  privacy: { title: "Privacy", body: "We collect only what we need to print, post and support your order. Full policy to be written with counsel before launch." },
  terms: { title: "Terms of sale", body: "Cards are printed as approved in your proof. Full terms to be written with counsel before launch." },
};

export function generateStaticParams() {
  return Object.keys(DOCS).map((doc) => ({ doc }));
}

export default async function LegalPage({ params }: { params: Promise<{ doc: string }> }) {
  const { doc } = await params;
  const d = DOCS[doc];
  if (!d) notFound();
  return (
    <div className="mx-auto max-w-2xl px-4 py-12">
      <h1 className="text-4xl font-semibold">{d.title}</h1>
      <p className="mt-4 rounded-[var(--radius-sm)] border border-border bg-surface p-3 text-sm text-muted">
        Placeholder text. A lawyer must review before launch.
      </p>
      <p className="mt-4">{d.body}</p>
    </div>
  );
}
