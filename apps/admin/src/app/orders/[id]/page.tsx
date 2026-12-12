"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { Shell } from "@/components/Shell";
import { StatusBadge } from "@/components/StatusBadge";
import { useLoad } from "@/components/useLoad";
import { money, PUBLIC_API, when } from "@/lib/api";

type Order = {
  id: string; number: string; status: string; currency: string; market: string;
  subtotal: number; discount: number; shipping: number; tax: number; taxInclusive: boolean; total: number;
  /** null when the viewer's role does not include shipping addresses (e.g. Support, Billing). */
  address: Record<string, string | null> | null; customer: { name: string; email: string };
  createdAt: string; paidAt: string | null;
  /** null when the viewer's role does not include payment details (e.g. Support). */
  payments: { provider: string; status: string; amount: number; createdAt: string }[] | null;
  items: { id: string; designId: string; product: { name: string; panels: string[] }; paper: string; finish: string; quantity: number; lineAmount: number; job: { id: string; status: string; assignee: string | null; carrier: string | null; trackingNo: string | null } | null }[];
};

function Detail() {
  const { id } = useParams<{ id: string }>();
  const canSeeQueue = true;
  const { data: o, error } = useLoad<Order>(`/admin/orders/${id}`);
  if (error) return <p role="alert" style={{ color: "var(--color-error)" }}>{error}</p>;
  if (!o) return <p className="text-muted" role="status">Loading…</p>;
  const m = (n: number) => money(n, o.currency);
  const a = o.address;
  const sections = [a, true, o.payments].filter(Boolean).length;
  return (
    <>
      <Link href="/orders" className="text-sm text-muted hover:text-ink">← Orders</Link>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-semibold md:text-4xl">Order {o.number}</h1>
        <StatusBadge status={o.status} />
      </div>
      <p className="text-sm text-muted">Placed {when(o.createdAt)}{o.paidAt && ` · Paid ${when(o.paidAt)}`} · {o.customer.name} ({o.customer.email})</p>

      <ul className="mt-6 space-y-3">
        {o.items.map((i) => (
          <li key={i.id} className="card flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:gap-4">
            <div className="flex flex-1 items-center gap-3 sm:gap-4">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img crossOrigin="use-credentials" src={`${PUBLIC_API}/v1/designs/${i.designId}/panels/${i.product.panels.includes("front") ? "front" : i.product.panels[0]}/preview?w=200`} alt="" className="h-20 w-auto shrink-0 rounded-sm border border-border sm:h-24" />
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{i.quantity} × {i.product.name}</p>
                <p className="text-sm text-muted">{i.paper}, {i.finish}</p>
                {i.job?.trackingNo && <p className="text-sm">Tracking: {i.job.carrier} {i.job.trackingNo}</p>}
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-2 sm:border-t-0 sm:pt-0 sm:justify-end">
              {i.job && (
                <>
                  <StatusBadge status={i.job.status} />
                  {canSeeQueue && <Link href={`/queue/${i.job.id}`} className="btn btn-secondary btn-sm">Print job</Link>}
                </>
              )}
              <p className="font-semibold">{m(i.lineAmount)}</p>
            </div>
          </li>
        ))}
      </ul>

      <div className={`mt-6 grid gap-4 ${sections >= 3 ? "md:grid-cols-3" : "md:grid-cols-2"}`}>
        {a && (
          <section className="card p-5">
            <h2 className="text-lg font-semibold">Ship to</h2>
            <address className="mt-2 text-sm not-italic">{a.name}<br />{a.line1}<br />{a.line2 && <>{a.line2}<br /></>}{a.city}, {a.region} {a.postalCode}<br />{a.country}</address>
          </section>
        )}
        <section className="card p-5">
          <h2 className="text-lg font-semibold">Totals</h2>
          <dl className="mt-2 grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 text-sm">
            <dt className="text-muted">Subtotal</dt><dd>{m(o.subtotal)}</dd>
            <dt className="text-muted">Discount</dt><dd>−{m(o.discount)}</dd>
            <dt className="text-muted">Shipping</dt><dd>{m(o.shipping)}</dd>
            <dt className="text-muted">Tax{o.taxInclusive ? " (incl.)" : ""}</dt><dd>{m(o.tax)}</dd>
            <dt className="font-semibold">Total</dt><dd className="font-semibold">{m(o.total)}</dd>
          </dl>
        </section>
        {o.payments && (
          <section className="card p-5">
            <h2 className="text-lg font-semibold">Payments</h2>
            {o.payments.length === 0 ? <p className="mt-2 text-sm text-muted">No payment yet.</p> : (
              <ul className="mt-2 space-y-1 text-sm">
                {o.payments.map((p, i) => <li key={i}>{p.provider === "test" ? "Test payment" : p.provider}: {p.status}, {m(p.amount)}</li>)}
              </ul>
            )}
          </section>
        )}
      </div>
    </>
  );
}

export default function OrderPage() {
  return <Shell admin><Detail /></Shell>;
}
