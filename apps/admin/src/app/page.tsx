"use client";

export const dynamic = "force-dynamic";

import Link from "next/link";
import { PageTitle, Shell } from "@/components/Shell";
import { useLoad } from "@/components/useLoad";
import { money } from "@/lib/api";

type Stats = {
  orders: Record<string, number>;
  jobs: Record<string, number>;
  customers: number;
  unassignedJobs: number;
  designs: { published: number; awaitingApproval: number };
  staff: { total: number; active: number; withoutTwoStep: number; invited: number };
  revenue: { currency: string; total: number }[];
};

type Tone = "info" | "primary" | "secondary" | "warning" | "error" | "success";
const TONE: Record<Tone, string> = {
  info: "var(--color-info)", primary: "var(--color-primary)", secondary: "var(--color-secondary)",
  warning: "var(--color-warning)", error: "var(--color-error)", success: "var(--color-success)",
};

function Tile({ label, value, href, tone, hint }: { label: string; value: number | string; href?: string; tone?: Tone; hint?: string }) {
  const hot = typeof value === "number" && value > 0 && (tone === "warning" || tone === "error");
  const inner = (
    <>
      <p className="text-sm text-muted">{label}</p>
      <p className="mt-1 font-heading text-4xl font-semibold" style={tone && (hot || (tone !== "warning" && tone !== "error")) ? { color: TONE[tone] } : undefined}>{value}</p>
      {hint && <p className="mt-1 text-xs text-muted">{hint}</p>}
    </>
  );
  return href ? <Link href={href} className="card tilt-hover block p-5">{inner}</Link> : <div className="card p-5">{inner}</div>;
}

const Section = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <section className="mb-8">
    <h2 className="mb-3 text-lg font-semibold">{title}</h2>
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{children}</div>
  </section>
);

export default function Overview() {
  const { data, error } = useLoad<Stats>("/admin/stats");
  const j = data?.jobs ?? {};

  return (
    <Shell admin>
      <PageTitle title="Overview" />
      {error && <p role="alert" style={{ color: "var(--color-error)" }}>{error}</p>}
      {data && (
        <>
          <Section title="Needs attention">
            <Tile label="Jobs waiting for a printer" value={data.unassignedJobs} href="/queue?scope=unassigned" tone="warning" hint="Queued with nobody assigned" />
            <Tile label="Print jobs on hold" value={j.ON_HOLD ?? 0} href="/queue?status=ON_HOLD" tone="warning" />
            <Tile label="Templates awaiting approval" value={data.designs.awaitingApproval} href="/review" tone="warning" hint="Submitted by designers" />
            <Tile label="Without two-step verification" value={data.staff.withoutTwoStep} href="/team" tone="warning" hint="Active, but not protected" />
          </Section>

          <Section title="Printing right now">
            <Tile label="Waiting in queue" value={j.QUEUED ?? 0} href="/queue" tone="info" />
            <Tile label="Being printed" value={j.PRINTING ?? 0} href="/queue?status=PRINTING" tone="primary" />
            <Tile label="Printed, to ship" value={j.PRINTED ?? 0} href="/queue?status=PRINTED" tone="secondary" />
            <Tile label="Shipped" value={j.SHIPPED ?? 0} href="/queue?status=SHIPPED" tone="success" />
          </Section>

          <Section title="Business">
            <Tile label="Orders shipped" value={data.orders.SHIPPED ?? 0} href="/orders?status=SHIPPED" />
            <Tile label="Customers" value={data.customers} />
            <Tile label="Live templates" value={data.designs.published} href="/studio" tone="success" />
            {data.revenue.length === 0 && <Tile label="Revenue" value="—" />}
            {data.revenue.map((r) => <Tile key={r.currency} label={`Paid revenue (${r.currency})`} value={money(r.total, r.currency)} />)}
          </Section>
        </>
      )}
    </Shell>
  );
}
