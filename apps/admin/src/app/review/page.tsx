"use client";

import Link from "next/link";
import type { Product, StudioDesign } from "@magicalmails/configuration";
import { PageTitle, Shell } from "@/components/Shell";
import { useLoad } from "@/components/useLoad";
import { PUBLIC_API, when } from "@/lib/api";

/** The admin's queue of templates that designers have submitted and are waiting for a decision. */
export default function ReviewPage() {
  const { data, error } = useLoad<StudioDesign[]>("/admin/layouts?status=SUBMITTED");
  const cards = useLoad<Product[]>("/admin/layouts/cards");
  const card = (id: string) => cards.data?.find((c) => c.id === id);

  return (
    <Shell admin>
      <PageTitle title="Template approval" />
      <p className="mb-4 max-w-2xl text-sm text-muted">
        Templates designers have submitted, oldest first. Open one to look it over, then approve it, ask for changes, or reject it.
        Approving does not put it on sale: you set the price and publish it afterwards.
      </p>
      {error && <p role="alert" style={{ color: "var(--color-error)" }}>{error}</p>}
      {data && data.length === 0 && <p className="text-muted" role="status">Nothing is waiting for review.</p>}
      {data && data.length > 0 && (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {[...data].sort((a, b) => (a.submittedAt ?? "").localeCompare(b.submittedAt ?? "")).map((d) => {
            const c = card(d.productId);
            const panel = c?.panels[0];
            return (
              <li key={d.id} className="card flex flex-col overflow-hidden">
                <Link href={`/studio/${d.id}`} className="block bg-[color-mix(in_srgb,var(--color-ink)_6%,var(--color-paper))]" aria-label={`Review ${d.name}`}>
                  {panel && d.backgroundFiles?.[panel] ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={`${PUBLIC_API}/v1/layouts/${d.id}/panels/${panel}/preview?w=420&v=${encodeURIComponent(d.updatedAt)}`} alt="" className="mx-auto h-56 w-auto object-contain py-3" />
                  ) : (
                    <div className="grid h-56 place-items-center text-sm text-muted">No preview</div>
                  )}
                </Link>
                <div className="flex flex-1 flex-col gap-2 p-4">
                  <h2 className="text-base font-semibold">{d.name} <span className="text-sm font-normal text-muted">v{d.version}</span></h2>
                  <p className="text-sm text-muted">{c?.name ?? "Card"} · {d.author?.name ?? "No owner"} · submitted {d.submittedAt ? when(d.submittedAt) : "—"}</p>
                  <Link href={`/studio/${d.id}`} className="btn btn-primary btn-sm mt-auto self-start">Review</Link>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </Shell>
  );
}
