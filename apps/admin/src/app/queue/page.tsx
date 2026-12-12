"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { PageTitle, Shell } from "@/components/Shell";
import { StatusBadge } from "@/components/StatusBadge";
import { useLoad } from "@/components/useLoad";
import { api, ApiError, when } from "@/lib/api";
import { isAdmin, useSession } from "@/lib/session";

type Job = {
  id: string; status: string; orderNumber: string; market: string; product: string;
  paper: string; finish: string; quantity: number; tier: "GENERAL" | "PREMIUM"; attempt: number; dueAt: string | null; assignee: { id: string; name: string } | null; orderedAt: string;
  itemIndex: number; itemCount: number;
};

type Scope = "mine" | "unassigned" | "all";

const STATUS_FILTERS = [
  ["", "Active"],
  ["QUEUED", "Queued"],
  ["PRINTING", "Printing"],
  ["QC_CHECK", "Quality check"],
  ["PACKED", "Packed"],
  ["ON_HOLD", "On hold"],
  ["SHIPPED", "Shipped"],
] as const;

function Queue() {
  const { me } = useSession();
  const params = useSearchParams();
  const router = useRouter();
  const canWork = true; // both roles that reach this screen (Admin, Production) work jobs
  const canAssign = isAdmin(me);

  const status = params.get("status") ?? "";
  const tier = params.get("tier") === "PREMIUM" ? "PREMIUM" : "GENERAL";
  const { data, error, reload } = useLoad<Job[]>(`/staff/jobs?tier=${tier}${status ? `&status=${status}` : ""}`);

  // Printers start on their own list, or on Unassigned when they have nothing yet so new work is in front of them.
  // Supervisors (who assign jobs) start from the whole queue. This is decided ONCE, when the first list arrives,
  // so claiming a job never makes the screen jump to another tab underneath the person using it.
  const isPrinter = canWork && !canAssign;
  const [startScope, setStartScope] = useState<Scope | null>(null);
  if (startScope === null && data && me) {
    const hasOwn = data.some((j) => j.assignee?.id === me.user.id);
    setStartScope(isPrinter ? (hasOwn ? "mine" : "unassigned") : "all");
  }
  const defaultScope: Scope = startScope ?? (isPrinter ? "mine" : "all");
  const scope = (params.get("scope") as Scope | null) ?? defaultScope;
  const [busyId, setBusyId] = useState<string | null>(null);
  const [claimError, setClaimError] = useState("");

  const go = (next: { scope?: Scope; status?: string; tier?: "GENERAL" | "PREMIUM" }) => {
    const q = new URLSearchParams();
    const s = next.scope ?? scope;
    const st = next.status ?? status;
    if ((next.tier ?? tier) === "PREMIUM") q.set("tier", "PREMIUM");
    if (s !== defaultScope) q.set("scope", s);
    if (st) q.set("status", st);
    router.replace(q.size ? `/queue?${q}` : "/queue");
  };

  const mineOf = (jobs: Job[]) => jobs.filter((j) => j.assignee?.id === me?.user.id);
  const unassignedOf = (jobs: Job[]) => jobs.filter((j) => !j.assignee);
  const counts = data ? { mine: mineOf(data).length, unassigned: unassignedOf(data).length, all: data.length } : null;
  const rows = !data ? null : scope === "mine" ? mineOf(data) : scope === "unassigned" ? unassignedOf(data) : data;

  async function claim(id: string) {
    setBusyId(id);
    setClaimError("");
    try {
      await api("POST", `/staff/jobs/${id}/claim`, {});
      await reload();
    } catch (e) {
      setClaimError(e instanceof ApiError ? e.message : "Could not claim that job.");
      await reload();
    } finally {
      setBusyId(null);
    }
  }

  const SCOPES: { value: Scope; label: string }[] = [
    ...(canWork ? [{ value: "mine" as const, label: "My jobs" }] : []),
    { value: "unassigned", label: "Unassigned" },
    { value: "all", label: "All" },
  ];

  const emptyText =
    scope === "mine"
      ? "You have no jobs right now. Open Unassigned to pick one up."
      : scope === "unassigned"
        ? "Every job has a printer. New paid orders appear here automatically."
        : "Nothing here. New paid orders appear in the queue automatically.";

  return (
    <>
      <PageTitle title="Print queue" />

      <div role="group" aria-label="Queue" className="mb-3 flex flex-wrap gap-2">
        {(["GENERAL", "PREMIUM"] as const).map((t) => (
          <button key={t} className={`btn ${t === tier ? "btn-primary" : "btn-ghost"}`} aria-pressed={t === tier} onClick={() => go({ tier: t })}>
            {t === "GENERAL" ? "General queue" : "Premium queue"}
          </button>
        ))}
      </div>

      <div role="group" aria-label="Whose jobs" className="mb-3 flex flex-wrap gap-2">
        {SCOPES.map((s) => (
          <button key={s.value} className={`btn btn-sm ${s.value === scope ? "btn-primary" : "btn-ghost"}`} aria-pressed={s.value === scope} onClick={() => go({ scope: s.value })}>
            {s.label}{counts && <span className="ml-1 opacity-70">({counts[s.value]})</span>}
          </button>
        ))}
      </div>
      <div role="group" aria-label="Filter by status" className="mb-4 flex flex-wrap gap-2">
        {STATUS_FILTERS.map(([v, label]) => (
          <button key={v} className={`btn btn-sm ${v === status ? "btn-secondary" : "btn-ghost"}`} aria-pressed={v === status} onClick={() => go({ status: v })}>
            {label}
          </button>
        ))}
      </div>

      {error && <p role="alert" style={{ color: "var(--color-error)" }}>{error}</p>}
      {claimError && <p role="alert" className="mb-3 text-sm" style={{ color: "var(--color-error)" }}>{claimError}</p>}
      {rows && rows.length === 0 && <p className="text-muted" role="status">{emptyText}</p>}
      {rows && rows.length > 0 && (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr><th>Order</th><th>Card</th><th>Qty</th><th>Paper</th><th>Status</th><th>Printer</th><th>Due</th><th><span className="sr-only">Actions</span></th></tr>
            </thead>
            <tbody>
              {rows.map((j) => (
                <tr key={j.id}>
                  <td className="font-semibold">{j.orderNumber} <span className="text-xs font-normal text-muted">{j.market}</span>{j.itemCount > 1 && <span className="ml-1 text-xs font-normal text-muted">item {j.itemIndex} of {j.itemCount}</span>}{j.attempt > 1 && <span className="ml-1 text-xs font-normal" style={{ color: "var(--color-warning)" }}>Reprint {j.attempt - 1}</span>}</td>
                  <td>{j.product}</td>
                  <td>{j.quantity}</td>
                  <td className="text-muted">{j.paper}, {j.finish}</td>
                  <td><StatusBadge status={j.status} /></td>
                  <td>{j.assignee ? (j.assignee.id === me?.user.id ? "You" : j.assignee.name) : <span className="text-muted">Unassigned</span>}</td>
                  <td className="whitespace-nowrap text-muted">{j.dueAt ? when(j.dueAt) : when(j.orderedAt)}</td>
                  <td>
                    <div className="flex gap-2">
                      {canWork && j.status === "QUEUED" && !j.assignee && (
                        <button className="btn btn-primary btn-sm" disabled={busyId === j.id} onClick={() => claim(j.id)}>
                          {busyId === j.id ? "Claiming…" : "Claim"}
                        </button>
                      )}
                      <Link href={`/queue/${j.id}`} className="btn btn-secondary btn-sm">Open</Link>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

export default function QueuePage() {
  return (
    <Shell>
      <Suspense>
        <Queue />
      </Suspense>
    </Shell>
  );
}
