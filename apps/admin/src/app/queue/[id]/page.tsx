"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { AssignPicker, countLabel } from "@/components/AssignPicker";
import { ConfirmDialog } from "@/components/Dialogs";
import { Shell } from "@/components/Shell";
import { StatusBadge } from "@/components/StatusBadge";
import { useLoad } from "@/components/useLoad";
import { api, ApiError, PUBLIC_API, when } from "@/lib/api";
import { isAdmin, useSession } from "@/lib/session";

type Printer = { id: string; name: string; openJobs: number };

type Job = {
  id: string; status: string; orderNumber: string; market: string; product: string; paper: string; finish: string; quantity: number;
  assignee: { id: string; name: string } | null; orderedAt: string; designId: string; panels: string[];
  sizeMm: { flat: { w: number; h: number }; folded: { w: number; h: number } | null; bleed: number };
  holdReason: string | null; carrier: string | null; trackingNo: string | null;
  shipTo: Record<string, string | null>; allowed: string[];
  tier: "GENERAL" | "PREMIUM"; attempt: number; dueAt: string | null; canReportDefect: boolean;
  defects: { id: string; attempt: number; reason: string; note: string | null; createdAt: string }[];
};

const PANEL_LABEL: Record<string, string> = {
  front: "Front", back: "Back", "outside-back": "Outside back", "inside-left": "Inside left", "inside-right": "Inside right",
};

function Detail() {
  const { id } = useParams<{ id: string }>();
  const { me } = useSession();
  const { data: job, error, reload } = useLoad<Job>(`/staff/jobs/${id}`);
  const canAssign = isAdmin(me);
  const canWork = true;
  const printers = useLoad<Printer[]>(canAssign ? "/staff/jobs/assignees" : null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [mode, setMode] = useState<"" | "hold" | "ship" | "defect">("");
  const [busy, setBusy] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);

  async function claim() {
    setBusy(true);
    setMsg(null);
    try {
      await api("POST", `/staff/jobs/${id}/claim`, {});
      setMsg({ ok: true, text: "This job is now yours." });
      await reload();
    } catch (e) {
      setMsg({ ok: false, text: e instanceof ApiError ? e.message : "Could not claim that job." });
    } finally {
      setBusy(false);
    }
  }

  async function act(body: Record<string, unknown>, done: string) {
    setBusy(true);
    setMsg(null);
    setFields({});
    try {
      await api("POST", `/staff/jobs/${id}/transition`, body);
      setMsg({ ok: true, text: done });
      setMode("");
      await reload();
    } catch (e) {
      if (e instanceof ApiError) {
        setMsg({ ok: false, text: e.message });
        setFields(e.fields);
      }
    } finally {
      setBusy(false);
    }
  }

  if (error) return <p role="alert" style={{ color: "var(--color-error)" }}>{error}</p>;
  if (!job) return <p className="text-muted" role="status">Loading…</p>;

  const can = (s: string) => job.allowed.includes(s);
  const a = job.shipTo;
  const size = job.sizeMm.folded
    ? `${job.sizeMm.folded.w} × ${job.sizeMm.folded.h} mm folded (${job.sizeMm.flat.w} × ${job.sizeMm.flat.h} mm flat)`
    : `${job.sizeMm.flat.w} × ${job.sizeMm.flat.h} mm`;

  return (
    <>
      <Link href="/queue" className="text-sm text-muted hover:text-ink">← Print queue</Link>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold sm:text-3xl md:text-4xl">{job.orderNumber} · {job.quantity} × {job.product}</h1>
        <StatusBadge status={job.status} />
      </div>
      <p className="mt-1 text-sm text-muted">Ordered {when(job.orderedAt)} · <b>{job.tier === "PREMIUM" ? "Premium" : "General"}</b>{job.dueAt ? ` · due ${when(job.dueAt)}` : ""}{job.attempt > 1 ? ` · reprint ${job.attempt - 1}` : ""} · {job.paper}, {job.finish} · {size} + {job.sizeMm.bleed} mm bleed · {job.assignee ? `Printer: ${job.assignee.name}` : "Unassigned"}</p>
      {job.status === "ON_HOLD" && job.holdReason && (
        <p role="status" className="mt-3 rounded-[var(--radius-sm)] border border-border bg-surface p-3 text-sm" style={{ color: "var(--color-warning)" }}>On hold: {job.holdReason}</p>
      )}

      <div className="mt-6 grid gap-6 lg:grid-cols-[1.5fr_1fr]">
        <section aria-labelledby="proof-h">
          <h2 id="proof-h" className="text-lg font-semibold">What to print</h2>
          <ul className="mt-3 grid grid-cols-2 gap-3 sm:gap-4 sm:grid-cols-4 lg:grid-cols-2 xl:grid-cols-4">
            {job.panels.map((p) => (
              <li key={p}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img crossOrigin="use-credentials" src={`${PUBLIC_API}/v1/designs/${job.designId}/panels/${p}/preview?w=420`} alt={`${PANEL_LABEL[p] ?? p} panel`} className="w-full rounded-sm border border-border bg-white" />
                <p className="mt-1 text-center text-sm text-muted">{PANEL_LABEL[p] ?? p}</p>
              </li>
            ))}
          </ul>
          <a href={`${PUBLIC_API}/v1/staff/jobs/${job.id}/print.pdf`} target="_blank" rel="noreferrer" className="btn btn-primary mt-4 w-full text-center sm:w-auto">
            Open print file (PDF)
          </a>
          <p className="mt-2 text-xs text-muted">One page per panel at final size including bleed. Print {job.quantity} {job.quantity === 1 ? "copy" : "copies"}. Opening the file is recorded in the activity log.</p>
        </section>

        <section className="space-y-4">
          <div className="card p-5">
            <h2 className="text-lg font-semibold">Post to</h2>
            <address className="mt-2 text-sm not-italic">
              {a.name}<br />{a.line1}<br />{a.line2 && <>{a.line2}<br /></>}{a.city}, {a.region} {a.postalCode}<br />{a.country}
              {a.phone && <><br />Phone: {a.phone}</>}
            </address>
          </div>

          <div className="card space-y-3 p-5">
            <h2 className="text-lg font-semibold">Next step</h2>
            {msg && <p role={msg.ok ? "status" : "alert"} className="text-sm" style={{ color: msg.ok ? "var(--color-success)" : "var(--color-error)" }}>{msg.text}</p>}

            {job.allowed.length === 0 && <p className="text-sm text-muted">This job is finished.{job.trackingNo && ` Tracking: ${job.carrier} ${job.trackingNo}.`}</p>}

            <div className="flex flex-wrap gap-2">
              {canWork && job.status === "QUEUED" && !job.assignee && (
                <button className="btn btn-secondary" disabled={busy} onClick={claim}>Claim this job</button>
              )}
              {/* Only the primary "Start printing" appears while queued. From quality check or packed,
                  going back to printing is a correction, shown as a quieter "Send back to printing". */}
              {can("PRINTING") && job.status === "QUEUED" && (
                <button className="btn btn-primary" disabled={busy} onClick={() => act({ to: "PRINTING" }, "You are now printing this job.")}>Start printing</button>
              )}
              {can("PRINTING") && job.status !== "QUEUED" && (
                <button className="btn btn-secondary" disabled={busy} onClick={() => act({ to: "PRINTING" }, "Sent back to printing.")}>Send back to printing</button>
              )}
              {can("QC_CHECK") && job.status !== "PACKED" && <button className="btn btn-primary" disabled={busy} onClick={() => act({ to: "QC_CHECK" }, "Printed. Now check the quality.")}>Printed, check quality</button>}
              {can("PACKED") && <button className="btn btn-primary" disabled={busy} onClick={() => act({ to: "PACKED" }, "Quality approved and packed.")}>Quality OK, packed</button>}
              {job.canReportDefect && <button className="btn btn-secondary" disabled={busy} onClick={() => setMode("defect")}>Report a defect…</button>}
              {can("SHIPPED") && <button className="btn btn-primary" disabled={busy} onClick={() => setMode("ship")}>Mark shipped…</button>}
              {can("ON_HOLD") && <button className="btn btn-secondary" disabled={busy} onClick={() => setMode("hold")}>Put on hold…</button>}
              {can("QUEUED") && <button className="btn btn-secondary" disabled={busy} onClick={() => act({ to: "QUEUED" }, "Returned to the queue.")}>Return to queue</button>}
              {can("CANCELLED") && canAssign && (
                <button className="btn btn-danger" disabled={busy} onClick={() => setConfirmCancel(true)}>Cancel print job</button>
              )}
            </div>

            {mode === "hold" && (
              <form className="space-y-2" onSubmit={(e) => { e.preventDefault(); void act({ to: "ON_HOLD", holdReason: String(new FormData(e.currentTarget).get("reason")) }, "Put on hold."); }}>
                <label htmlFor="reason" className="text-sm font-medium">Why is it on hold?</label>
                <input id="reason" name="reason" className="field" placeholder="For example: photo is blurry, paper out of stock" required minLength={3} />
                {fields.holdReason && <p className="text-sm" style={{ color: "var(--color-error)" }}>{fields.holdReason}</p>}
                <button className="btn btn-secondary btn-sm" disabled={busy}>Confirm hold</button>
              </form>
            )}

            {mode === "defect" && (
              <form
                className="space-y-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  const f = new FormData(e.currentTarget);
                  setBusy(true);
                  setMsg(null);
                  api("POST", `/staff/jobs/${id}/defect`, { reason: f.get("reason"), note: String(f.get("note") ?? "") || undefined })
                    .then(async () => { setMode(""); setMsg({ ok: true, text: `Defect recorded. It is back in the ${job.tier === "PREMIUM" ? "Premium" : "General"} queue for a reprint.` }); await reload(); })
                    .catch((err) => setMsg({ ok: false, text: err instanceof ApiError ? err.message : "Could not record the defect." }))
                    .finally(() => setBusy(false));
                }}
              >
                <label htmlFor="defect-reason" className="text-sm font-medium">What went wrong?</label>
                <input id="defect-reason" name="reason" className="field" placeholder="For example: colour banding, torn edge, misaligned fold" required minLength={3} />
                <label htmlFor="defect-note" className="text-sm font-medium">Notes (optional)</label>
                <input id="defect-note" name="note" className="field" maxLength={500} />
                <p className="text-xs text-muted">The customer is not charged again. The reprint keeps the same printing speed.</p>
                <button className="btn btn-secondary btn-sm" disabled={busy}>Record defect and reprint</button>
              </form>
            )}

            {mode === "ship" && (
              <form className="space-y-2" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); void act({ to: "SHIPPED", carrier: f.get("carrier"), trackingNo: f.get("trackingNo") }, "Marked as shipped. The customer can now see the tracking number."); }}>
                <div>
                  <label htmlFor="carrier" className="text-sm font-medium">Carrier</label>
                  <input id="carrier" name="carrier" className="field mt-1" placeholder="India Post, Canada Post…" required />
                  {fields.carrier && <p className="text-sm" style={{ color: "var(--color-error)" }}>{fields.carrier}</p>}
                </div>
                <div>
                  <label htmlFor="trackingNo" className="text-sm font-medium">Tracking number</label>
                  <input id="trackingNo" name="trackingNo" className="field mt-1" required />
                  {fields.trackingNo && <p className="text-sm" style={{ color: "var(--color-error)" }}>{fields.trackingNo}</p>}
                </div>
                <button className="btn btn-primary btn-sm" disabled={busy}>Confirm shipped</button>
              </form>
            )}
          </div>

          {job.defects.length > 0 && (
            <div className="card p-5">
              <h2 className="text-lg font-semibold">Defects</h2>
              <ul className="mt-2 space-y-1 text-sm">
                {job.defects.map((d) => (
                  <li key={d.id}>Run {d.attempt}: {d.reason}{d.note ? `. ${d.note}` : ""} <span className="text-muted">({when(d.createdAt)})</span></li>
                ))}
              </ul>
            </div>
          )}

          {canAssign && printers.data && job.status !== "SHIPPED" && job.status !== "CANCELLED" && (
            <AssignPicker
              title="Printer"
              currentId={job.assignee?.id ?? null}
              currentName={job.assignee?.name ?? null}
              noneText="No printer yet. Any printer can claim it."
              options={printers.data.map((p) => ({ id: p.id, name: p.name, detail: countLabel(p.openJobs, "job") }))}
              emptyHint="There are no active Printing & Production staff yet. Add one on the Team page."
              onSave={async (assigneeId) => {
                await api("POST", `/staff/jobs/${job.id}/assign`, { assigneeId });
                await reload();
                await printers.reload();
              }}
            />
          )}
        </section>
      </div>

      <ConfirmDialog
        open={confirmCancel}
        title="Cancel this print job?"
        confirmLabel="Cancel job"
        cancelLabel="Keep job"
        danger
        busy={busy}
        onClose={() => setConfirmCancel(false)}
        onConfirm={async () => { setConfirmCancel(false); await act({ to: "CANCELLED" }, "Job cancelled."); }}
      >
        The order item will not be printed. This cannot be undone.
      </ConfirmDialog>
    </>
  );
}

export default function JobPage() {
  return (
    <Shell>
      <Detail />
    </Shell>
  );
}
