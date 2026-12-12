"use client";

import Link from "next/link";
import { PageTitle, Shell } from "@/components/Shell";
import { useLoad } from "@/components/useLoad";
import { money } from "@/lib/api";
import type { Product } from "@magicalmails/configuration";

export default function ProductsPage() {
  const { data, error } = useLoad<Product[]>("/admin/products");
  return (
    <Shell admin>
      <PageTitle title="Card types">
        <Link href="/products/new" className="btn btn-primary">Add a card type</Link>
      </PageTitle>
      {error && <p role="alert" style={{ color: "var(--color-error)" }}>{error}</p>}
      {data && (
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>Card type</th><th>Size</th><th>Panels</th><th>Price (US$)</th><th>Status</th><th><span className="sr-only">Edit</span></th></tr></thead>
            <tbody>
              {data.map((p) => (
                <tr key={p.id}>
                  <td className="font-semibold">{p.name}{p.sample && <span className="ml-2 text-xs font-normal text-muted">sample</span>}</td>
                  <td className="text-muted">{p.foldedMm ? `${p.foldedMm.w}×${p.foldedMm.h} mm folded` : `${p.flatMm.w}×${p.flatMm.h} mm`}</td>
                  <td>{p.panels.length}</td>
                  <td>{typeof p.prices?.US?.amount === "number" ? money(p.prices.US.amount, "USD") : "—"}</td>
                  <td>{p.enabled ? "On sale" : <span style={{ color: "var(--color-warning)" }}>Hidden</span>}</td>
                  <td><Link href={`/products/${p.id}`} className="btn btn-secondary btn-sm">Edit</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Shell>
  );
}
