"use client";

import { useState } from "react";
import { PageTitle, Shell } from "@/components/Shell";
import { useLoad } from "@/components/useLoad";
import { api, ApiError } from "@/lib/api";

type Settings = {
  premiumEnabled: boolean;
  premiumFee: { US: { amount: number } };
  generalDays: number;
  premiumDays: number;
};

function ProductionSettings() {
  const { data, error, reload } = useLoad<Settings>("/admin/production-settings");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [premium, setPremium] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);

  if (error) return <p role="alert" style={{ color: "var(--color-error)" }}>{error}</p>;
  if (!data) return <p className="text-muted" role="status">Loading…</p>;
  const on = premium ?? data.premiumEnabled;

  async function save(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const minor = (k: string) => Math.round(Number(f.get(k) || 0) * 100);
    setBusy(true);
    setMsg(null);
    setFields({});
    try {
      await api("PUT", "/admin/production-settings", {
        premiumEnabled: on,
        premiumFee: { US: { amount: minor("feeUS") } },
        generalDays: Number(f.get("generalDays")),
        premiumDays: Number(f.get("premiumDays")),
      });
      setPremium(null);
      await reload();
      setMsg({ ok: true, text: "Saved. Customers see the new options straight away." });
    } catch (err) {
      if (err instanceof ApiError) { setFields(err.fields); setMsg({ ok: false, text: err.message }); }
      else setMsg({ ok: false, text: "Could not save." });
    } finally {
      setBusy(false);
    }
  }

  const Err = ({ k }: { k: string }) => (fields[k] ? <p className="mt-1 text-sm" style={{ color: "var(--color-error)" }}>{fields[k]}</p> : null);

  return (
    <>
      <PageTitle title="Production settings" />
      <p className="mb-4 max-w-2xl text-sm text-muted">
        Customers pick General or Premium production when they order. Printing staff work them from two separate queues.
        Premium is about print priority, not paper or postage. Turn it off to hide the choice.
      </p>
      <form onSubmit={save} className="card max-w-2xl space-y-5 p-5" noValidate>
        {msg && <p role={msg.ok ? "status" : "alert"} className="text-sm" style={{ color: msg.ok ? "var(--color-success)" : "var(--color-error)" }}>{msg.text}</p>}

        <fieldset className="space-y-2">
          <legend className="text-base font-semibold">General</legend>
          <div className="max-w-48">
            <label htmlFor="generalDays" className="text-sm">Target days to print</label>
            <input id="generalDays" name="generalDays" type="number" min="1" max="60" className="field mt-1" defaultValue={data.generalDays} required />
            <Err k="generalDays" />
          </div>
        </fieldset>

        <fieldset className="space-y-3">
          <legend className="text-base font-semibold">Premium</legend>
          <label className="flex items-center gap-2 text-sm font-medium">
            <input type="checkbox" checked={on} onChange={(e) => setPremium(e.target.checked)} /> Offer Premium production to customers
          </label>
          <div className="grid gap-4 sm:grid-cols-3">
            <div><label htmlFor="feeUS" className="text-sm">Extra per card (US$)</label><input id="feeUS" name="feeUS" type="number" step="0.01" min="0" className="field mt-1" defaultValue={typeof data.premiumFee?.US?.amount === "number" ? (data.premiumFee.US.amount / 100).toFixed(2) : "0.00"} /></div>
            <div><label htmlFor="premiumDays" className="text-sm">Target days to print</label><input id="premiumDays" name="premiumDays" type="number" min="1" max="60" className="field mt-1" defaultValue={data.premiumDays} required /><Err k="premiumDays" /></div>
          </div>
          <p className="text-xs text-muted">Only promise a target your printers can really meet. Shipping speed is chosen separately at checkout.</p>
        </fieldset>

        <button className="btn btn-primary" disabled={busy}>{busy ? "Saving…" : "Save settings"}</button>
      </form>
    </>
  );
}

export default function SettingsPage() {
  return <Shell admin><ProductionSettings /></Shell>;
}
