"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { Product } from "@magicalmails/configuration";
import { ConfirmDialog } from "@/components/Dialogs";
import { useLoad } from "@/components/useLoad";
import { api, ApiError } from "@/lib/api";

// Flat cards have two faces; folded cards open out into four panels. Inside-left / inside-right
// only exist on a folded card, so the choices depend on the fold.
const FLAT_PANELS = [["front", "Front"], ["back", "Back"]] as const;
const FOLDED_PANELS = [
  ["outside-back", "Outside back"], ["front", "Front"], ["inside-left", "Inside left"], ["inside-right", "Inside right"],
] as const;

const slugify = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);
const list = (s: string) => s.split(",").map((x) => x.trim()).filter(Boolean);

export function ProductForm({ product }: { product?: Product }) {
  const router = useRouter();
  const [name, setName] = useState(product?.name ?? "");
  const [slug, setSlug] = useState(product?.slug ?? "");
  const [slugTouched, setSlugTouched] = useState(!!product);
  const [folded, setFolded] = useState(!!product?.foldedMm);
  const [panels, setPanels] = useState<string[]>(product?.panels ?? ["front", "back"]);
  const [enabled, setEnabled] = useState(product?.enabled ?? true);
  const [allowDownload, setAllowDownload] = useState(product?.allowDownload ?? false);
  const [papers, setPapers] = useState<string[]>(product?.papers ?? []);
  const materials = useLoad<{ id: string; name: string; active: boolean }[]>("/admin/materials");
  // Offer active materials, plus any the card already has (so an old choice is not silently lost).
  const paperChoices = [
    ...(materials.data ?? []).filter((m) => m.active).map((m) => m.name),
    ...(product?.papers ?? []).filter((p) => !(materials.data ?? []).some((m) => m.name === p && m.active)),
  ];
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [fields, setFields] = useState<Record<string, string>>({});

  const FieldError = ({ k }: { k: string }) => (fields[k] ? <p className="mt-1 text-sm" style={{ color: "var(--color-error)" }}>{fields[k]}</p> : null);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const num = (k: string) => Number(f.get(k));
    const minor = (k: string) => Math.round(Number(f.get(k)) * 100);
    const body = {
      slug, name,
      blurb: f.get("blurb"),
      flatW: num("flatW"), flatH: num("flatH"),
      foldedW: folded ? num("foldedW") : null, foldedH: folded ? num("flatH") : null,
      panels, bleedMm: num("bleedMm"), safeMm: num("safeMm"),
      papers, finishes: list(String(f.get("finishes"))),
      prices: { US: { amount: minor("priceUS") } },
      enabled, allowDownload, disabledReason: enabled ? null : String(f.get("disabledReason") ?? "") || null,
    };
    setBusy(true);
    setError("");
    setFields({});
    try {
      if (product) await api("PATCH", `/admin/products/${product.id}`, body);
      else await api("POST", "/admin/products", body);
      router.push("/products");
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
        setFields(err.fields);
      } else setError("Something went wrong.");
      setBusy(false);
    }
  }

  const [confirmDelete, setConfirmDelete] = useState(false);

  async function remove() {
    if (!product) return;
    setConfirmDelete(false);
    try {
      await api("DELETE", `/admin/products/${product.id}`);
      router.push("/products");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not delete.");
    }
  }

  const togglePanel = (id: string) => setPanels((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));

  return (
    <form onSubmit={onSubmit} className="card max-w-3xl space-y-5 p-5" noValidate>
      {error && <p role="alert" className="text-sm" style={{ color: "var(--color-error)" }}>{error}</p>}

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="name" className="text-sm font-medium">Name</label>
          <input id="name" className="field mt-1" value={name} required onChange={(e) => { setName(e.target.value); if (!slugTouched) setSlug(slugify(e.target.value)); }} />
          <FieldError k="name" />
        </div>
        <div>
          <label htmlFor="slug" className="text-sm font-medium">Web address</label>
          <input id="slug" className="field mt-1" value={slug} required onChange={(e) => { setSlug(slugify(e.target.value)); setSlugTouched(true); }} />
          <p className="mt-1 text-xs text-muted">/cards/{slug || "your-card"}</p>
          <FieldError k="slug" />
        </div>
      </div>

      <div>
        <label htmlFor="blurb" className="text-sm font-medium">Short description</label>
        <textarea id="blurb" name="blurb" className="field mt-1" rows={2} defaultValue={product?.blurb} required />
        <FieldError k="blurb" />
      </div>

      <fieldset className="space-y-3">
        <legend className="text-sm font-semibold">Size (millimetres, after trimming)</legend>
        <div className="grid gap-4 sm:grid-cols-3">
          <div><label htmlFor="flatW" className="text-sm">Flat width</label><input id="flatW" name="flatW" type="number" step="0.1" className="field mt-1" defaultValue={product?.flatMm.w} required /><FieldError k="flatW" /></div>
          <div><label htmlFor="flatH" className="text-sm">Height</label><input id="flatH" name="flatH" type="number" step="0.1" className="field mt-1" defaultValue={product?.flatMm.h} required /><FieldError k="flatH" /></div>
          <div><label htmlFor="bleedMm" className="text-sm">Bleed</label><input id="bleedMm" name="bleedMm" type="number" step="0.5" className="field mt-1" defaultValue={product?.bleedMm ?? 3} required /></div>
        </div>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={folded} onChange={(e) => { setFolded(e.target.checked); setPanels(e.target.checked ? ["outside-back", "front", "inside-left", "inside-right"] : ["front", "back"]); }} /> This is a folded card</label>
        {folded && (
          <div className="grid gap-4 sm:grid-cols-3">
            <div><label htmlFor="foldedW" className="text-sm">Folded width</label><input id="foldedW" name="foldedW" type="number" step="0.1" className="field mt-1" defaultValue={product?.foldedMm?.w} required /><FieldError k="foldedW" /></div>
          </div>
        )}
        <div className="max-w-40"><label htmlFor="safeMm" className="text-sm">Safe margin</label><input id="safeMm" name="safeMm" type="number" step="0.5" className="field mt-1" defaultValue={product?.safeMm ?? 5} required /></div>
      </fieldset>

      <fieldset>
        <legend className="text-sm font-semibold">Printed panels</legend>
        <p className="text-xs text-muted">{folded ? "Folded cards have front, inside-left, inside-right and outside-back." : "Flat cards have a front and a back. Tick \u201cThis is a folded card\u201d above for inside panels."}</p>
        <div className="mt-2 flex flex-wrap gap-4">
          {(folded ? FOLDED_PANELS : FLAT_PANELS).map(([id, label]) => (
            <label key={id} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={panels.includes(id)} onChange={() => togglePanel(id)} /> {label}</label>
          ))}
        </div>
        <FieldError k="panels" />
      </fieldset>

      <fieldset>
        <legend className="text-sm font-semibold">Papers customers can choose</legend>
        <p className="text-xs text-muted">From your <Link href="/materials" className="underline">Materials</Link> list. Choose at least one.</p>
        <div className="mt-2 flex flex-wrap gap-4">
          {paperChoices.map((name) => (
            <label key={name} className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={papers.includes(name)} onChange={() => setPapers((p) => (p.includes(name) ? p.filter((x) => x !== name) : [...p, name]))} /> {name}
            </label>
          ))}
          {materials.data && paperChoices.length === 0 && <p className="text-sm text-muted">No materials yet. Add one on the Materials page first.</p>}
        </div>
        <FieldError k="papers" />
      </fieldset>

      <div className="max-w-md">
        <label htmlFor="finishes" className="text-sm font-medium">Finishes (comma separated)</label>
        <input id="finishes" name="finishes" className="field mt-1" defaultValue={product?.finishes.join(", ") ?? "Matte"} required />
        <FieldError k="finishes" />
      </div>

      <fieldset>
        <legend className="text-sm font-semibold">Price per card</legend>
        <p className="text-xs text-muted">Shown to customers in US dollars. No tax is added at checkout.</p>
        <div className="mt-2 grid gap-4 sm:grid-cols-2">
          <div><label htmlFor="priceUS" className="text-sm">Price per card (US$)</label><input id="priceUS" name="priceUS" type="number" step="0.01" min="0" className="field mt-1" defaultValue={product && typeof product.prices?.US?.amount === "number" ? product.prices.US.amount / 100 : ""} required /></div>
        </div>
      </fieldset>

      <div>
        <label className="flex items-center gap-2 text-sm font-medium"><input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} /> On sale (customers can design and order it)</label>
        <label className="flex items-center gap-2 text-sm font-medium"><input type="checkbox" checked={allowDownload} onChange={(e) => setAllowDownload(e.target.checked)} /> Let customers download their own files after they pay</label>
        {!enabled && (
          <div className="mt-2">
            <label htmlFor="disabledReason" className="text-sm">Message customers see</label>
            <input id="disabledReason" name="disabledReason" className="field mt-1" defaultValue={product?.disabledReason} placeholder="Coming soon" />
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <button className="btn btn-primary" disabled={busy}>{busy ? "Saving…" : product ? "Save changes" : "Add card"}</button>
        <Link href="/products" className="btn btn-ghost">Cancel</Link>
        {product && <button type="button" className="btn btn-danger ml-auto" onClick={() => setConfirmDelete(true)}>Delete</button>}
        {product && (
          <ConfirmDialog open={confirmDelete} title={`Delete "${product.name}"?`} confirmLabel="Delete card" danger onClose={() => setConfirmDelete(false)} onConfirm={remove}>
            This cannot be undone. A card that customers have already ordered cannot be deleted; turn it off instead.
          </ConfirmDialog>
        )}
      </div>
    </form>
  );
}
