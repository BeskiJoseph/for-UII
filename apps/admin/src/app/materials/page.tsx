"use client";

import { useState } from "react";
import { ConfirmDialog } from "@/components/Dialogs";
import { PageTitle, Shell } from "@/components/Shell";
import { useLoad } from "@/components/useLoad";
import { api, ApiError } from "@/lib/api";

type Money = { amount: number };
type Material = { id: string; name: string; surcharge: { US: Money }; active: boolean; sortOrder: number; usedBy: number };

const major = (m?: Money | null) => (typeof m?.amount === "number" ? (m.amount / 100).toFixed(2) : "0.00");
const minor = (v: FormDataEntryValue | null) => Math.round(Number(v || 0) * 100);

function Materials() {
  const { data, error, reload } = useLoad<Material[]>("/admin/materials");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [formError, setFormError] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const [toDelete, setToDelete] = useState<Material | null>(null);
  const [deleteError, setDeleteError] = useState("");
  const [busy, setBusy] = useState(false);

  const body = (f: FormData, active: boolean) => ({
    name: String(f.get("name") ?? "").trim(),
    surcharge: { US: { amount: minor(f.get("surchargeUS")) } },
    active,
  });

  async function add(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    setFormError("");
    try {
      await api("POST", "/admin/materials", body(new FormData(form), true));
      form.reset();
      setMsg({ ok: true, text: "Material added. It can now be chosen on a card type." });
      await reload();
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : "Could not add the material.");
    }
  }

  async function save(m: Material, e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setMsg(null);
    try {
      await api("PATCH", `/admin/materials/${m.id}`, body(f, m.active));
      setEditing(null);
      setMsg({ ok: true, text: "Saved." });
      await reload();
    } catch (err) {
      setMsg({ ok: false, text: err instanceof ApiError ? err.message : "Could not save." });
    }
  }

  async function toggle(m: Material) {
    setMsg(null);
    try {
      await api("PATCH", `/admin/materials/${m.id}`, { name: m.name, surcharge: { US: { amount: m.surcharge?.US?.amount ?? 0 } }, active: !m.active });
      setMsg({ ok: true, text: m.active ? "Turned off. It is hidden from new designs and orders." : "Turned on." });
      await reload();
    } catch (err) {
      setMsg({ ok: false, text: err instanceof ApiError ? err.message : "Could not change it." });
    }
  }

  async function remove() {
    if (!toDelete) return;
    setBusy(true);
    setDeleteError("");
    try {
      await api("DELETE", `/admin/materials/${toDelete.id}`);
      setToDelete(null);
      await reload();
    } catch (err) {
      setDeleteError(err instanceof ApiError ? err.message : "Could not delete.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageTitle title="Materials" />
      <p className="mb-4 max-w-2xl text-sm text-muted">
        The paper stocks you offer. Card types pick from this list, so designers and customers only ever see what you can print.
        The extra price is added to each card. Turning a material off hides it from new designs and orders; past orders keep it.
      </p>

      <form onSubmit={add} className="card mb-6 grid max-w-3xl gap-4 p-5 sm:grid-cols-4" noValidate>
        <h2 className="text-lg font-semibold sm:col-span-4">Add a material</h2>
        {formError && <p role="alert" className="text-sm sm:col-span-4" style={{ color: "var(--color-error)" }}>{formError}</p>}
        <div className="sm:col-span-2"><label htmlFor="m-name" className="text-sm font-medium">Name</label><input id="m-name" name="name" className="field mt-1" placeholder="350 gsm silk" required /></div>
        <div><label htmlFor="m-us" className="text-sm font-medium">Extra per card (US$)</label><input id="m-us" name="surchargeUS" type="number" step="0.01" min="0" defaultValue="0" className="field mt-1" /></div>
        <div className="sm:col-span-4"><button className="btn btn-primary">Add material</button></div>
      </form>

      {msg && <p role={msg.ok ? "status" : "alert"} className="mb-3 text-sm" style={{ color: msg.ok ? "var(--color-success)" : "var(--color-error)" }}>{msg.text}</p>}
      {error && <p role="alert" style={{ color: "var(--color-error)" }}>{error}</p>}
      {data && data.length === 0 && <p className="text-muted" role="status">No materials yet. Add one above.</p>}
      {data && data.length > 0 && (
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>Material</th><th>Extra (US$)</th><th>Used by</th><th>Status</th><th><span className="sr-only">Actions</span></th></tr></thead>
            <tbody>
              {data.map((m) =>
                editing === m.id ? (
                  <tr key={m.id}>
                    <td colSpan={6}>
                      <form onSubmit={(e) => void save(m, e)} className="grid gap-3 sm:grid-cols-[1fr_8rem_auto]">
                        <input name="name" aria-label="Name" defaultValue={m.name} className="field" disabled={m.usedBy > 0} title={m.usedBy > 0 ? "In use by a card type, so the name is fixed." : undefined} />
                        <input name="surchargeUS" aria-label="Extra per card" type="number" step="0.01" min="0" defaultValue={major(m.surcharge.US)} className="field" />
                        <div className="flex gap-2"><button className="btn btn-primary btn-sm">Save</button><button type="button" className="btn btn-ghost btn-sm" onClick={() => setEditing(null)}>Cancel</button></div>
                      </form>
                    </td>
                  </tr>
                ) : (
                  <tr key={m.id}>
                    <td className="font-semibold">{m.name}</td>
                    <td>{major(m.surcharge.US)}</td>
                    <td className="text-muted">{m.usedBy} {m.usedBy === 1 ? "card type" : "card types"}</td>
                    <td>{m.active ? "On" : <span style={{ color: "var(--color-warning)" }}>Off</span>}</td>
                    <td>
                      <div className="flex flex-wrap gap-2">
                        <button className="btn btn-secondary btn-sm" onClick={() => setEditing(m.id)}>Edit</button>
                        <button className="btn btn-secondary btn-sm" onClick={() => void toggle(m)}>{m.active ? "Turn off" : "Turn on"}</button>
                        <button className="btn btn-ghost btn-sm" onClick={() => { setDeleteError(""); setToDelete(m); }}>Delete</button>
                      </div>
                    </td>
                  </tr>
                ),
              )}
            </tbody>
          </table>
        </div>
      )}

      <ConfirmDialog open={toDelete !== null} title={`Delete "${toDelete?.name ?? ""}"?`} confirmLabel="Delete material" danger busy={busy} error={deleteError} onClose={() => setToDelete(null)} onConfirm={remove}>
        A material used by a card type cannot be deleted. Turn it off instead.
      </ConfirmDialog>
    </>
  );
}

export default function MaterialsPage() {
  return <Shell admin><Materials /></Shell>;
}
