"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { TEMPLATE_STATUSES, TEMPLATE_STATUS_LABEL, type Product, type StudioDesign, type TemplateStatus } from "@magicalmails/configuration";
import { Chips } from "@/components/Chips";
import { ConfirmDialog } from "@/components/Dialogs";
import { Dialog } from "@/components/Dialog";
import { PageTitle, Shell } from "@/components/Shell";
import { useLoad } from "@/components/useLoad";
import { api, ApiError, PUBLIC_API, when } from "@/lib/api";
import { isAdmin, useSession } from "@/lib/session";

type View = "ALL" | TemplateStatus;

const TONE: Record<TemplateStatus, string> = {
  DRAFT: "var(--color-muted, #6b7280)", SUBMITTED: "var(--color-info)", CHANGES_REQUESTED: "var(--color-warning)",
  APPROVED: "var(--color-secondary)", REJECTED: "var(--color-error)", PUBLISHED: "var(--color-success)",
  UNPUBLISHED: "var(--color-muted, #6b7280)", ARCHIVED: "var(--color-muted, #6b7280)",
};

function Studio() {
  const { me } = useSession();
  const router = useRouter();
  const seesEveryone = isAdmin(me);

  const { data, error, reload } = useLoad<StudioDesign[]>("/admin/layouts");
  const cards = useLoad<Product[]>("/admin/layouts/cards");
  const cardName = (id: string) => cards.data?.find((c) => c.id === id)?.name ?? "Card";
  const firstPanel = (id: string) => cards.data?.find((c) => c.id === id)?.panels[0];

  const [view, setView] = useState<View>("ALL");
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState("");
  const [busy, setBusy] = useState(false);
  const [toDelete, setToDelete] = useState<StudioDesign | null>(null);
  const [deleteError, setDeleteError] = useState("");
  const [notice, setNotice] = useState("");

  // Archived templates stay out of "All"; they have their own tab.
  const show = (d: StudioDesign) => (view === "ALL" ? d.status !== "ARCHIVED" : d.status === view);
  const rows = data ? data.filter(show) : null;
  const count = (v: View) => (data ? data.filter((d) => (v === "ALL" ? d.status !== "ARCHIVED" : d.status === v)).length : undefined);
  const waiting = data ? data.filter((d) => d.status === "SUBMITTED").length : 0;
  const canDelete = (d: StudioDesign) =>
    seesEveryone ? d.status !== "PUBLISHED" : d.author?.id === me?.user.id && (d.status === "DRAFT" || d.status === "CHANGES_REQUESTED");

  async function create(fields: { name: string; productId: string; category: string; description: string }) {
    setBusy(true);
    setCreateError("");
    try {
      const d = await api<StudioDesign>("POST", "/admin/layouts", {
        productId: fields.productId,
        name: fields.name,
        category: fields.category || undefined,
        description: fields.description || undefined,
      });
      router.push(`/studio/${d.id}`);
    } catch (e) {
      setCreateError(e instanceof ApiError ? e.message : "Could not create the design.");
      setBusy(false);
    }
  }

  async function duplicate(d: StudioDesign) {
    setNotice("");
    try {
      const copy = await api<StudioDesign>("POST", `/admin/layouts/${d.id}/duplicate`, {});
      router.push(`/studio/${copy.id}`);
    } catch (e) {
      setNotice(e instanceof ApiError ? e.message : "Could not make a copy.");
    }
  }

  async function remove() {
    if (!toDelete) return;
    setBusy(true);
    setDeleteError("");
    try {
      await api("DELETE", `/admin/layouts/${toDelete.id}`);
      setToDelete(null);
      await reload();
    } catch (e) {
      setDeleteError(e instanceof ApiError ? e.message : "Could not delete.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageTitle title="Design studio">
        <button className="btn btn-primary" onClick={() => { setCreateError(""); setCreating(true); }}>New design</button>
      </PageTitle>
      <p className="mb-4 max-w-2xl text-sm text-muted">
        {seesEveryone
          ? "Every template. Designers submit them; you review, price and publish them. Archive the ones you no longer want."
          : "The templates you have made. Open one to keep editing, submit it when it is ready, or copy it to try a new version. Only the admin approves, prices and publishes."}
      </p>
      {seesEveryone && waiting > 0 && (
        <p role="status" className="mb-4 rounded-[var(--radius-sm)] border border-border bg-surface p-3 text-sm font-semibold" style={{ color: "var(--color-info)" }}>
          {waiting} {waiting === 1 ? "template is" : "templates are"} waiting for review. <Link href="/review" className="underline">Open the approval queue</Link>
        </p>
      )}
      {notice && <p role="alert" className="mb-3 text-sm" style={{ color: "var(--color-error)" }}>{notice}</p>}

      <Chips<View>
        label="Show"
        primary
        value={view}
        onChange={setView}
        options={[
          { value: "ALL" as View, label: "All", count: count("ALL") },
          ...TEMPLATE_STATUSES.filter((s) => (count(s) ?? 0) > 0 || s === view).map((s) => ({ value: s as View, label: TEMPLATE_STATUS_LABEL[s], count: count(s) })),
        ]}
      />

      {error && <p role="alert" style={{ color: "var(--color-error)" }}>{error}</p>}
      {rows && rows.length === 0 && (
        <p className="text-muted" role="status">
          {view === "ALL" ? "No designs yet. Press New design to start your first card." : "No designs here."}
        </p>
      )}

      {rows && rows.length > 0 && (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {rows.map((d) => {
            const panel = firstPanel(d.productId);
            const hasThumb = !!(panel && d.backgroundFiles?.[panel]);
            const tone = TONE[d.status];
            return (
              <li key={d.id} className="card flex flex-col overflow-hidden">
                <Link href={`/studio/${d.id}`} className="block bg-[color-mix(in_srgb,var(--color-ink)_6%,var(--color-paper))]" aria-label={`Open ${d.name}`}>
                  {hasThumb ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={`${PUBLIC_API}/v1/layouts/${d.id}/panels/${panel}/preview?w=420&v=${encodeURIComponent(d.updatedAt)}`} alt="" className="mx-auto h-56 w-auto object-contain py-3" />
                  ) : (
                    <div className="grid h-56 place-items-center text-sm text-muted">Nothing saved yet</div>
                  )}
                </Link>
                <div className="flex flex-1 flex-col gap-2 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <h2 className="text-base font-semibold">{d.name}</h2>
                    <span className="shrink-0 rounded-full border px-2.5 py-0.5 text-xs font-medium" style={{ color: tone, borderColor: tone }}>
                      {TEMPLATE_STATUS_LABEL[d.status]}
                    </span>
                  </div>
                  <p className="text-sm text-muted">
                    {cardName(d.productId)}{seesEveryone && d.author ? ` · ${d.author.name}` : ""} · {when(d.updatedAt)}
                  </p>
                  {(d.status === "CHANGES_REQUESTED" || d.status === "REJECTED") && d.reviewNote && (
                    <p className="rounded-[var(--radius-sm)] border p-2 text-sm" style={{ borderColor: TONE[d.status] }}>
                      <b>{d.status === "REJECTED" ? "Rejected:" : "Needs changes:"}</b> {d.reviewNote}
                    </p>
                  )}
                  <div className="mt-auto flex flex-wrap gap-2 pt-1">
                    <Link href={`/studio/${d.id}`} className="btn btn-primary btn-sm">Open</Link>
                    <button className="btn btn-secondary btn-sm" onClick={() => void duplicate(d)}>Duplicate</button>
                    {canDelete(d) && <button className="btn btn-ghost btn-sm" onClick={() => { setDeleteError(""); setToDelete(d); }}>Delete</button>}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <NewDesign
        open={creating}
        cards={cards.data ?? []}
        busy={busy}
        error={createError}
        onClose={() => setCreating(false)}
        onCreate={create}
      />
      <ConfirmDialog
        open={toDelete !== null}
        title={`Delete "${toDelete?.name ?? ""}"?`}
        confirmLabel="Delete design"
        danger
        busy={busy}
        error={deleteError}
        onClose={() => setToDelete(null)}
        onConfirm={remove}
      >
        This cannot be undone. A template that customers have already used cannot be deleted; archive it instead.
      </ConfirmDialog>
    </>
  );
}

/** Pick the card, name the design, and give it a category and description. Everything else happens in the workspace. */
function NewDesign({
  open, cards, busy, error, onClose, onCreate,
}: {
  open: boolean;
  cards: Product[];
  busy: boolean;
  error: string;
  onClose: () => void;
  onCreate: (fields: { name: string; productId: string; category: string; description: string }) => void | Promise<void>;
}) {
  const [productId, setProductId] = useState("");
  const [name, setName] = useState("");
  const [category, setCategory] = useState("");
  const [description, setDescription] = useState("");

  // Reset the form each time it opens, defaulting the card to the first one.
  useEffect(() => {
    if (open) { setProductId(cards[0]?.id ?? ""); setName(""); setCategory(""); setDescription(""); }
  }, [open, cards]);

  const canCreate = productId !== "" && name.trim().length >= 2;

  return (
    <Dialog open={open} title="New design" onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (canCreate && !busy) void onCreate({ name: name.trim(), productId, category: category.trim(), description: description.trim() });
        }}
      >
        <p className="text-sm text-muted">Choose the card this design is for and give it a name. You can upload artwork or build the card in the workspace.</p>
        <div className="mt-3">
          <label htmlFor="nd-card" className="text-sm font-medium">Card</label>
          <select id="nd-card" className="field mt-1" value={productId} onChange={(e) => setProductId(e.target.value)}>
            {cards.map((c) => <option key={c.id} value={c.id}>{c.name}{c.enabled ? "" : " (not on sale)"}</option>)}
          </select>
        </div>
        <div className="mt-3">
          <label htmlFor="nd-name" className="text-sm font-medium">Design name</label>
          <input id="nd-name" className="field mt-1" value={name} maxLength={80} placeholder="Birthday – Gold confetti" onChange={(e) => setName(e.target.value)} />
        </div>
        <div className="mt-3">
          <label htmlFor="nd-category" className="text-sm font-medium">Category <span className="font-normal text-muted">(optional)</span></label>
          <input id="nd-category" className="field mt-1" value={category} maxLength={60} placeholder="Birthday, Wedding, Thank you…" onChange={(e) => setCategory(e.target.value)} />
        </div>
        <div className="mt-3">
          <label htmlFor="nd-desc" className="text-sm font-medium">Description <span className="font-normal text-muted">(optional)</span></label>
          <textarea id="nd-desc" className="field mt-1" rows={2} value={description} maxLength={300} placeholder="A short line customers see with this design." onChange={(e) => setDescription(e.target.value)} />
        </div>
        {error && <p role="alert" className="mt-3 text-sm" style={{ color: "var(--color-error)" }}>{error}</p>}
        <div className="mt-4 flex flex-col-reverse justify-end gap-2 sm:flex-row">
          <button type="button" className="btn btn-ghost w-full sm:w-auto" onClick={onClose} disabled={busy}>Cancel</button>
          <button className="btn btn-primary w-full sm:w-auto" disabled={!canCreate || busy}>{busy ? "Please wait…" : "Create and open"}</button>
        </div>
      </form>
    </Dialog>
  );
}

export default function StudioPage() {
  return (
    <Shell admin>
      <Studio />
    </Shell>
  );
}
