"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { Layout, Product, Region } from "@magicalmails/configuration";
import { api, PUBLIC_API } from "@/lib/api";
import { breakPct } from "@/lib/pricing";
import { PrintOptionsFields, usePrintOptions } from "./PrintOptions";
import { useSession } from "@/lib/session";
import { MAX_QTY } from "@/lib/store";
import { useMarketFormat } from "@/components/Price";
import { panelSpecs, PX_PER_MM } from "./geometry";
import { ACCEPTED_IMAGE_TYPES, ImageError, prepareImage } from "./images";
import {
  composePanel,
  loadRegionFonts,
  panelToJpeg,
  panelToPng,
  photoDpi,
  type LayoutValues,
  type PhotoValue,
  type RegionValue,
} from "./layoutRender";

const DRAFT_PREFIX = "magicalmails-layout-";
const MIN_DPI = 150;

type Saved = { v: 1; layoutId: string; values: LayoutValues };

const bgUrl = (layoutId: string, panelId: string, kind: "preview" | "background") =>
  kind === "preview"
    ? `${PUBLIC_API}/v1/layouts/${layoutId}/panels/${panelId}/preview?w=1200`
    : `${PUBLIC_API}/v1/layouts/${layoutId}/panels/${panelId}/background`;

/**
 * The customer's side of a designer's card: the artwork is fixed, and the customer fills only the boxes the
 * designer marked (messages and photos). Everything else cannot be moved, resized or deleted.
 */
export function LayoutEditor({ product, layout }: { product: Product; layout: Layout }) {
  const specs = useMemo(() => panelSpecs(product), [product]);
  const regionsOf = useCallback((panelId: string): Region[] => layout.regions[panelId] ?? [], [layout.regions]);

  const [active, setActive] = useState(0);
  const [values, setValues] = useState<LayoutValues>({});
  const [restored, setRestored] = useState(false);
  const [preview, setPreview] = useState("");
  const [previewError, setPreviewError] = useState("");
  const [notice, setNotice] = useState("");
  const [saved, setSaved] = useState<"idle" | "saved" | "error">("idle");

  const print = usePrintOptions(product, layout.price ?? product.prices);
  const paper = print.paper;
  const [finish, setFinish] = useState(product.finishes[0]!);
  const [qty, setQty] = useState(1);
  const [proofs, setProofs] = useState<{ label: string; url: string }[]>([]);
  const [confirmed, setConfirmed] = useState(false);
  const [added, setAdded] = useState(false);
  const [ordering, setOrdering] = useState("");
  const [orderError, setOrderError] = useState("");

  const dialogRef = useRef<HTMLDialogElement>(null);
  const fileRefs = useRef<Record<string, HTMLInputElement | null>>({});
  const renderToken = useRef(0);
  const { user, refreshCart } = useSession();
  const router = useRouter();
  const { market, format } = useMarketFormat();

  const spec = specs[active]!;
  const regions = regionsOf(spec.id);
  const allRegions = useMemo(() => Object.values(layout.regions).flat(), [layout.regions]);

  /* ---------- resume a saved draft ---------- */

  useEffect(() => {
    try {
      const raw = localStorage.getItem(DRAFT_PREFIX + layout.id);
      const parsed = raw ? (JSON.parse(raw) as Saved) : null;
      if (parsed?.v === 1 && parsed.layoutId === layout.id) setValues(parsed.values);
    } catch {
      /* a corrupt draft is simply ignored */
    }
    setRestored(true);
  }, [layout.id]);

  useEffect(() => {
    if (!restored) return;
    const t = setTimeout(() => {
      try {
        localStorage.setItem(DRAFT_PREFIX + layout.id, JSON.stringify({ v: 1, layoutId: layout.id, values } satisfies Saved));
        setSaved("saved");
      } catch {
        setSaved("error");
      }
    }, 600);
    return () => clearTimeout(t);
  }, [values, restored, layout.id]);

  /* ---------- live preview of the active panel ---------- */

  useEffect(() => {
    if (!restored) return;
    const token = ++renderToken.current;
    const timer = setTimeout(async () => {
      try {
        await loadRegionFonts(regionsOf(spec.id));
        const sc = await composePanel({ bgUrl: bgUrl(layout.id, spec.id, "preview"), spec, regions: regionsOf(spec.id), values: values[spec.id] ?? {}, hints: true });
        const url = await panelToJpeg(sc, spec, 1000);
        if (token === renderToken.current) {
          setPreview(url);
          setPreviewError("");
        }
      } catch (e) {
        if (token === renderToken.current) setPreviewError(e instanceof Error ? e.message : "Could not draw the card.");
      }
    }, 120);
    return () => clearTimeout(timer);
  }, [values, active, restored, layout.id, spec, regionsOf]);

  /* ---------- editing ---------- */

  const setRegion = (panelId: string, regionId: string, patch: RegionValue | null) =>
    setValues((all) => {
      const panel = { ...(all[panelId] ?? {}) };
      if (patch === null) delete panel[regionId];
      else panel[regionId] = { ...panel[regionId], ...patch };
      return { ...all, [panelId]: panel };
    });

  const setPhotoPatch = (panelId: string, regionId: string, patch: Partial<PhotoValue>) =>
    setValues((all) => {
      const cur = all[panelId]?.[regionId]?.photo;
      if (!cur) return all;
      return { ...all, [panelId]: { ...all[panelId], [regionId]: { ...all[panelId]![regionId], photo: { ...cur, ...patch } } } };
    });

  const onFile = async (panelId: string, r: Region, file: File | undefined) => {
    if (!file) return;
    setNotice("");
    try {
      const img = await prepareImage(file);
      setRegion(panelId, r.id, { photo: { dataUrl: img.dataUrl, w: img.width, h: img.height, name: file.name, zoom: 1, dx: 0, dy: 0 } });
      setNotice(`Added ${file.name}.`);
    } catch (e) {
      setNotice(e instanceof ImageError ? e.message : "Something went wrong adding that image.");
    }
    const input = fileRefs.current[r.id];
    if (input) input.value = "";
  };

  /** Things worth telling the customer about before they order. */
  const warnings = useMemo(() => {
    const out: string[] = [];
    for (const s of specs) {
      for (const r of layout.regions[s.id] ?? []) {
        const v = values[s.id]?.[r.id];
        if (r.type === "image" && v?.photo && photoDpi(v.photo, r) < MIN_DPI) {
          out.push(`${r.label} on the ${s.label.toLowerCase()} looks low resolution (about ${photoDpi(v.photo, r)} dpi). It may print soft; try a larger original.`);
        }
        if (r.type === "image" && !v?.photo) out.push(`${r.label} on the ${s.label.toLowerCase()} is empty and will print blank.`);
        if (r.type === "text" && !(v?.text ?? "").trim()) out.push(`${r.label} on the ${s.label.toLowerCase()} is empty and will print blank.`);
      }
    }
    return out;
  }, [layout.regions, specs, values]);

  /* ---------- proof, sign-in, cart ---------- */

  const openProof = async () => {
    setConfirmed(false);
    setAdded(false);
    setOrderError("");
    try {
      await loadRegionFonts(allRegions);
      const out = await Promise.all(
        specs.map(async (s) => {
          const sc = await composePanel({ bgUrl: bgUrl(layout.id, s.id, "preview"), spec: s, regions: regionsOf(s.id), values: values[s.id] ?? {}, hints: false });
          return { label: s.label, url: await panelToJpeg(sc, s, 420) };
        }),
      );
      setProofs(out);
      dialogRef.current?.showModal();
    } catch (e) {
      setNotice(e instanceof Error ? e.message : "Could not prepare your proof.");
    }
  };

  const goAuth = (where: "login" | "signup") => {
    try {
      localStorage.setItem(DRAFT_PREFIX + layout.id, JSON.stringify({ v: 1, layoutId: layout.id, values } satisfies Saved));
    } catch {
      /* the redirect still works; the draft may be lost if storage is full */
    }
    router.push(`/${where}?next=${encodeURIComponent(`/design/${product.slug}?layout=${layout.id}`)}`);
  };

  const addToCart = async () => {
    if (!print.priceAvailable || !confirmed || !user) return;
    setOrdering("Saving your design…");
    setOrderError("");
    let designId: string | null = null;
    try {
      const created = await api<{ id: string }>("POST", "/designs", { productSlug: product.slug, layoutId: layout.id, document: values });
      designId = created.id;
      const mult = 300 / 25.4 / PX_PER_MM; // design px -> 300 dpi pixels
      await loadRegionFonts(allRegions);
      for (let i = 0; i < specs.length; i++) {
        const s = specs[i]!;
        setOrdering(`Preparing print file ${i + 1} of ${specs.length}…`);
        const sc = await composePanel({ bgUrl: bgUrl(layout.id, s.id, "background"), spec: s, regions: regionsOf(s.id), values: values[s.id] ?? {}, hints: false });
        const blob = await panelToPng(sc, mult);
        let res: Response;
        try {
          res = await fetch(`${PUBLIC_API}/v1/designs/${created.id}/panels/${s.id}`, {
            method: "PUT",
            credentials: "include",
            headers: { "Content-Type": "image/png" },
            body: blob,
          });
        } catch {
          throw new Error("Could not reach the server to upload the print file. Please check your connection and try again.");
        }
        if (!res.ok) {
          if (res.status === 413) {
            throw new Error("The print image is too large for the server. Please reduce the size of placed photos and try again.");
          }
          if (res.status === 401) {
            throw new Error("Your session has expired. Please sign in again.");
          }
          const err = await res.json().catch(() => ({}));
          throw new Error(typeof err?.message === "string" ? err.message : `Could not upload the print file (${res.status}).`);
        }
      }
      setOrdering("Adding to your cart…");
      await api("POST", "/cart", { designId: created.id, paper, tier: print.tier, finish, quantity: qty });
      await refreshCart();
      try {
        localStorage.removeItem(DRAFT_PREFIX + layout.id);
      } catch {
        /* nothing to clean up */
      }
      setAdded(true);
    } catch (e) {
      if (designId) {
        // Clean up partial incomplete design to avoid orphaned records
        api("DELETE", `/designs/${designId}`).catch(() => {});
      }
      setOrderError(e instanceof Error ? e.message : "Something went wrong. Please try again.");
    } finally {
      setOrdering("");
    }
  };

  const unit = print.unit;
  const discount = breakPct(qty) / 100;
  const total = { ...unit, amount: Math.round(unit.amount * qty * (1 - discount)) };

  return (
    <div className="mx-auto max-w-[1200px] px-3 py-4 md:px-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <Link href={`/cards/${product.slug}`} className="text-sm text-muted hover:text-ink">← {product.name}</Link>
          <h1 className="text-2xl font-semibold md:text-3xl">{layout.name}</h1>
          <p className="text-sm text-muted">The artwork is ready. Add your words and photos in the boxes below.</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <span role="status" aria-live="polite" className="text-sm text-muted">
            {saved === "saved" ? "Draft saved on this device" : saved === "error" ? "Not saved (no room left in this browser)" : ""}
          </span>
          <button className="btn btn-primary" onClick={() => void openProof()} disabled={!preview}>Review &amp; order</button>
        </div>
      </div>

      {specs.length > 1 && (
        <div role="tablist" aria-label="Card panels" className="mb-3 flex flex-wrap gap-2">
          {specs.map((s, i) => (
            <button key={s.id} role="tab" aria-selected={i === active} className={`btn ${i === active ? "btn-secondary" : "btn-ghost"}`} onClick={() => setActive(i)}>
              {s.label}
            </button>
          ))}
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-[1fr_340px]">
        <section aria-label="Card preview" className="min-w-0">
          <div className="flex justify-center rounded-[var(--radius-md)] bg-[color-mix(in_srgb,var(--color-ink)_7%,var(--color-paper))] p-3">
            <div className="relative w-full" style={{ maxWidth: `min(100%, ${Math.round((spec.width / spec.height) * 70)}vh)`, aspectRatio: `${spec.width} / ${spec.height}` }}>
              {preview ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={preview} alt={`Preview of the ${spec.label.toLowerCase()} of your card`} className="h-full w-full shadow-[var(--shadow-lift)]" data-testid="layout-preview" />
              ) : (
                <p role="status" className="absolute inset-0 grid place-items-center text-muted">{previewError || "Loading your card…"}</p>
              )}
            </div>
          </div>
          {previewError && preview && <p role="alert" className="mt-2 text-sm" style={{ color: "var(--color-error)" }}>{previewError}</p>}
          <p className="mt-2 text-xs text-muted">Dashed blue boxes show where your photos go. They do not print.</p>
        </section>

        <section aria-label="Your words and photos" className="card space-y-5 p-4">
          <h2 className="text-lg font-semibold">{spec.label}</h2>
          {regions.length === 0 && <p className="text-sm text-muted">There is nothing to change on this panel. It prints as designed.</p>}

          {regions.map((r) => {
            const v = values[spec.id]?.[r.id];
            if (r.type === "text") {
              const text = v?.text ?? "";
              const multiline = r.height > (r.defaultFontSize ?? 24) * 2.2;
              return (
                <div key={r.id} className="text-sm">
                  <label htmlFor={`f-${r.id}`} className="block font-medium">{r.label}</label>
                  {multiline ? (
                    <textarea id={`f-${r.id}`} className="field mt-1 min-h-24" maxLength={r.maxChars} value={text} onChange={(e) => setRegion(spec.id, r.id, { text: e.target.value })} />
                  ) : (
                    <input id={`f-${r.id}`} className="field mt-1" maxLength={r.maxChars} value={text} onChange={(e) => setRegion(spec.id, r.id, { text: e.target.value.replace(/\n/g, " ") })} />
                  )}
                  {r.maxChars && <p className="mt-1 text-xs text-muted">{text.length} of {r.maxChars} characters</p>}
                </div>
              );
            }
            const photo = v?.photo;
            return (
              <div key={r.id} className="text-sm">
                <p className="font-medium" id={`l-${r.id}`}>{r.label}</p>
                <input
                  ref={(el) => { fileRefs.current[r.id] = el; }}
                  type="file"
                  accept={ACCEPTED_IMAGE_TYPES.join(",")}
                  className="sr-only"
                  aria-label={`Choose a photo for ${r.label}`}
                  onChange={(e) => void onFile(spec.id, r, e.target.files?.[0])}
                />
                <div className="mt-1 flex flex-wrap gap-2">
                  <button className="btn btn-secondary" onClick={() => fileRefs.current[r.id]?.click()}>{photo ? "Replace photo" : "Choose a photo"}</button>
                  {photo && <button className="btn btn-ghost" onClick={() => setRegion(spec.id, r.id, null)}>Remove</button>}
                </div>
                {photo && (
                  <div className="mt-3 space-y-2">
                    <label className="block">Zoom
                      <input type="range" className="w-full" min={1} max={3} step={0.05} value={photo.zoom} onChange={(e) => setPhotoPatch(spec.id, r.id, { zoom: Number(e.target.value) })} />
                    </label>
                    <label className="block">Move left or right
                      <input type="range" className="w-full" min={-1} max={1} step={0.02} value={photo.dx} onChange={(e) => setPhotoPatch(spec.id, r.id, { dx: Number(e.target.value) })} />
                    </label>
                    <label className="block">Move up or down
                      <input type="range" className="w-full" min={-1} max={1} step={0.02} value={photo.dy} onChange={(e) => setPhotoPatch(spec.id, r.id, { dy: Number(e.target.value) })} />
                    </label>
                    <p className="text-xs text-muted">Moving only works once the photo is bigger than its box, so zoom in first.</p>
                  </div>
                )}
              </div>
            );
          })}

          <div aria-live="polite">{notice && <p className="text-sm text-muted">{notice}</p>}</div>
        </section>
      </div>

      <dialog ref={dialogRef} className="m-auto w-[min(920px,94vw)] rounded-[var(--radius-lg)] border border-border bg-surface p-0 text-ink backdrop:bg-black/50" aria-labelledby="lproof-h">
        <div className="max-h-[88dvh] overflow-y-auto p-5 md:p-7">
          <div className="flex items-start justify-between gap-3">
            <h2 id="lproof-h" className="text-2xl font-semibold md:text-3xl">Check your proof</h2>
            <button className="btn btn-ghost" onClick={() => dialogRef.current?.close()} aria-label="Close proof">Close</button>
          </div>
          <p className="mt-1 text-sm text-muted">This is what will be printed. The outer edge you see here is trimmed slightly.</p>

          <ul className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {proofs.map((p) => (
              <li key={p.label}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={p.url} alt={`${p.label} proof`} className="w-full rounded-sm border border-border" />
                <p className="mt-1 text-center text-sm text-muted">{p.label}</p>
              </li>
            ))}
          </ul>

          {warnings.length > 0 && (
            <ul className="mt-4 space-y-1 text-sm" style={{ color: "var(--color-warning)" }}>
              {warnings.map((w) => <li key={w}>⚠ {w}</li>)}
            </ul>
          )}

          <div className="mt-6 grid gap-4 sm:grid-cols-3">
            <PrintOptionsFields state={print} />
            <label className="text-sm">Finish
              <select className="field mt-1" value={finish} onChange={(e) => setFinish(e.target.value)}>
                {product.finishes.map((p) => <option key={p}>{p}</option>)}
              </select>
            </label>
            <label className="text-sm">Quantity
              <input type="number" min={1} max={MAX_QTY} className="field mt-1" value={qty} onChange={(e) => setQty(Math.min(MAX_QTY, Math.max(1, Math.floor(Number(e.target.value)) || 1)))} />
            </label>
          </div>

          <p className="mt-4 text-lg font-semibold">
            {print.priceAvailable ? format(total) : "USD pricing is not configured for this layout."}
            {print.priceAvailable && <span className="ml-2 text-sm font-normal text-muted">
              {discount > 0 ? `${discount * 100}% quantity discount applied. ` : ""}Tax and shipping at checkout.
            </span>}
          </p>

          <label className="mt-4 flex items-start gap-2 text-sm">
            <input type="checkbox" className="mt-1" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />
            I have checked the spelling and the photos. I understand the card is printed as shown.
          </label>

          {orderError && <p role="alert" className="mt-4 text-sm" style={{ color: "var(--color-error)" }}>{orderError}</p>}
          <div className="mt-5 flex flex-wrap items-center gap-3">
            {added ? null : user ? (
              <button className="btn btn-primary" disabled={!print.priceAvailable || !confirmed || !!ordering} onClick={() => void addToCart()}>
                {ordering || "Add to cart"}
              </button>
            ) : (
              <>
                <button className="btn btn-primary" onClick={() => goAuth("login")}>Sign in to order</button>
                <button className="btn btn-secondary" onClick={() => goAuth("signup")}>Create account</button>
                <span className="text-sm text-muted">Your words and photos are saved and waiting for you.</span>
              </>
            )}
            {added && (
              <>
                <Link href="/cart" className="btn btn-primary">View cart</Link>
                <button className="btn btn-secondary" onClick={() => dialogRef.current?.close()}>Keep editing</button>
                <span role="status" className="text-sm" style={{ color: "var(--color-success)" }}>Added to your cart.</span>
              </>
            )}
          </div>
        </div>
      </dialog>
    </div>
  );
}
