"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { PageTitle, Shell } from "@/components/Shell";
import { StatusBadge } from "@/components/StatusBadge";
import { useLoad } from "@/components/useLoad";
import { money, when } from "@/lib/api";

type Row = { id: string; number: string; status: string; email: string; total: number; currency: string; createdAt: string; itemCount: number };
const STATUSES = ["", "PENDING_PAYMENT", "PAID", "IN_PRODUCTION", "SHIPPED", "CANCELLED"];

function Orders() {
  const params = useSearchParams();
  const router = useRouter();
  const status = params.get("status") ?? "";
  const q = params.get("q") ?? "";
  const [text, setText] = useState(q);
  const qs = new URLSearchParams();
  if (status) qs.set("status", status);
  if (q) qs.set("q", q);
  const { data, error } = useLoad<Row[]>(`/admin/orders${qs.size ? `?${qs}` : ""}`);

  const go = (s: string, query: string) => {
    const n = new URLSearchParams();
    if (s) n.set("status", s);
    if (query) n.set("q", query);
    router.replace(n.size ? `/orders?${n}` : "/orders");
  };

  return (
    <>
      <PageTitle title="Orders" />
      <form className="mb-4 flex flex-wrap items-end gap-2 sm:gap-3" onSubmit={(e) => { e.preventDefault(); go(status, text); }} role="search">
        <label className="text-sm">Status
          <select className="field mt-1 !w-auto !min-h-[38px] !py-1 text-sm" value={status} onChange={(e) => go(e.target.value, q)}>
            {STATUSES.map((s) => <option key={s} value={s}>{s ? s.replace("_", " ").toLowerCase() : "All"}</option>)}
          </select>
        </label>
        <label className="min-w-[150px] flex-1 text-sm">Order number or email
          <input className="field mt-1 !min-h-[38px] !py-1 text-sm" value={text} onChange={(e) => setText(e.target.value)} placeholder="PG-1004 or name@…" />
        </label>
        <button className="btn btn-secondary btn-sm">Search</button>
      </form>
      {error && <p role="alert" style={{ color: "var(--color-error)" }}>{error}</p>}
      {data && data.length === 0 && <p className="text-muted" role="status">No orders match.</p>}
      {data && data.length > 0 && (
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>Order</th><th>Customer</th><th>Cards</th><th>Total</th><th>Status</th><th>Placed</th><th><span className="sr-only">Open</span></th></tr></thead>
            <tbody>
              {data.map((o) => (
                <tr key={o.id}>
                  <td className="font-semibold">{o.number}</td>
                  <td>{o.email}</td>
                  <td>{o.itemCount}</td>
                  <td>{money(o.total, o.currency)}</td>
                  <td><StatusBadge status={o.status} /></td>
                  <td className="whitespace-nowrap text-muted">{when(o.createdAt)}</td>
                  <td><Link href={`/orders/${o.id}`} className="btn btn-secondary btn-sm">Open</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

export default function OrdersPage() {
  return <Shell admin><Suspense><Orders /></Suspense></Shell>;
}
