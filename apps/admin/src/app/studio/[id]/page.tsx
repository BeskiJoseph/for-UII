"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  TEMPLATE_STATUS_LABEL, panelSpecs,
  type PanelDocument, type Product, type Region, type StudioDesign, type TemplateStatus,
} from "@magicalmails/configuration";
import { Dialog } from "@/components/Dialog";
import { ConfirmDialog, NoteDialog } from "@/components/Dialogs";
import { Shell } from "@/components/Shell";
import { useLoad } from "@/components/useLoad";
import { emptyDocument, regionsFromObjects, type SavedObject } from "@/components/studio/document";
import { DesignCanvas, type CanvasHandle, type EditPatch, type LayerInfo, type SelInfo } from "@/components/studio/DesignCanvas";
import { Properties } from "@/components/studio/Properties";
import { runPreflight, type PreflightIssue } from "@/components/studio/preflight";
import { renderPanelPng } from "@/components/studio/render";
import { api, ApiError, PUBLIC_API, upload } from "@/lib/api";
import { isAdmin, useSession } from "@/lib/session";

type Msg = { ok: boolean; text: string } | null;
type Pending = "publish" | "offline" | "archive" | "delete" | "changes" | "reject" | null;

const TONE: Record<TemplateStatus, string> = {
  DRAFT: "var(--color-muted, #6b7280)", SUBMITTED: "var(--color-info)", CHANGES_REQUESTED: "var(--color-warning)",
  APPROVED: "var(--color-secondary)", REJECTED: "var(--color-error)", PUBLISHED: "var(--color-success)",
  UNPUBLISHED: "var(--color-muted, #6b7280)", ARCHIVED: "var(--color-muted, #6b7280)",
};

function Workspace() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { me } = useSession();
  const { data: design, error, reload } = useLoad<StudioDesign>(`/admin/layouts/${id}`);
  const cards = useLoad<Product[]>("/admin/layouts/cards");
  const product = cards.data?.find((p) => p.id === design?.productId) ?? null;

  const canvas = useRef<CanvasHandle>(null);
  const docs = useRef<Record<string, PanelDocument>>({});
  const seeded = useRef(false);
  const photoInput = useRef<HTMLInputElement>(null);
  const artInput = useRef<HTMLInputElement>(null);
  const coverInput = useRef<HTMLInputElement>(null);
  const pdfInput = useRef<HTMLInputElement>(null);
  // Added to image links so a replaced picture is fetched again instead of coming from the browser cache.
  const [stamp] = useState(() => Date.now());

  const [active, setActive] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [bg, setBg] = useState("#ffffff");
  const [dirty, setDirty] = useState<Set<string>>(new Set());
  const [artVersion, setArtVersion] = useState(0);
  const [sel, setSel] = useState<SelInfo | null>(null);
  const [layers, setLayers] = useState<LayerInfo[]>([]);
  const [history, setHistory] = useState({ canUndo: false, canRedo: false });
  const [guides, setGuides] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [canvasReady, setCanvasReady] = useState(false);
  const [msg, setMsg] = useState<Msg>(null);
  const [pending, setPending] = useState<Pending>(null);
  const [dialogError, setDialogError] = useState("");
  const [rulers, setRulers] = useState(true);
  const [zoom, setZoom] = useState(100);
  const [canvasKey, setCanvasKey] = useState(0);
  const [check, setCheck] = useState<{ issues: PreflightIssue[]; intent: "check" | "submit" } | null>(null);
  const [recovered, setRecovered] = useState<{ at: number; name: string; docs: Record<string, PanelDocument> } | null>(null);
  const replaceInput = useRef<HTMLInputElement>(null);
  const draftTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latest = useRef({ designId: "", active: null as string | null, name: "" });

  const specs = product ? panelSpecs(product) : [];
  const spec = specs.find((s) => s.id === active) ?? null;

  const isOwner = !!design && design.author?.id === me?.user.id;
  const isManager = isAdmin(me);
  // Mirrors the server: a designer edits their own draft or one with changes requested. The admin edits anything that
  // is not waiting for review, live, or archived.
  const status = design?.status;
  const canEdit = !!design && (isManager
    ? status !== "PUBLISHED" && status !== "SUBMITTED" && status !== "ARCHIVED"
    : isOwner && (status === "DRAFT" || status === "CHANGES_REQUESTED"));
  const canSubmit = !!design && (isOwner || isManager) && (status === "DRAFT" || status === "CHANGES_REQUESTED");
  const canAuthor = true; // both roles that reach the studio (Admin, Designer) author designs
  const nameChanged = !!design && name.trim() !== design.name;
  const isDirty = dirty.size > 0 || nameChanged;

  // Load what was saved, once.
  useEffect(() => {
    if (!design || !product || seeded.current) return;
    seeded.current = true;
    setName(design.name);
    docs.current = { ...((design.document ?? {}) as Record<string, PanelDocument>) };
    const first = product.panels[0] ?? null;
    setActive(first);
    setBg(first ? docs.current[first]?.bg ?? "#ffffff" : "#ffffff");
    // Offer to bring back work that was never saved to the server (a crash, a closed tab).
    try {
      const raw = localStorage.getItem(`studio-draft:${design.id}`);
      const draft = raw ? (JSON.parse(raw) as { at: number; name: string; docs: Record<string, PanelDocument> }) : null;
      if (draft && canEdit && draft.at > Date.parse(design.updatedAt) + 2000) setRecovered(draft);
      else if (draft) localStorage.removeItem(`studio-draft:${design.id}`);
    } catch {
      /* a damaged copy is simply ignored */
    }
  }, [design, product]);

  // Warn before closing the tab with unsaved work.
  useEffect(() => {
    if (!isDirty) return;
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [isDirty]);

  latest.current = { designId: design?.id ?? "", active, name };
  const markDirty = useCallback(() => {
    setDirty((prev) => (active && !prev.has(active) ? new Set(prev).add(active) : prev));
    // Keep a copy of the work in this browser, so a crash or a closed tab does not lose it. The server copy is still
    // only updated by Save.
    if (draftTimer.current) clearTimeout(draftTimer.current);
    draftTimer.current = setTimeout(() => {
      const l = latest.current;
      if (!l.designId) return;
      try {
        const snapshot = { ...docs.current };
        if (canvas.current && l.active) snapshot[l.active] = canvas.current.getDocument();
        localStorage.setItem(`studio-draft:${l.designId}`, JSON.stringify({ at: Date.now(), name: l.name, docs: snapshot }));
      } catch {
        /* storage full or blocked: Save still works */
      }
    }, 1500);
  }, [active]);

  const artSrc = useCallback((panelId: string, width: number) => {
    if (!design) return null;
    const hasArt = !!design.artFiles?.[panelId];
    // A design from before the studio existed: show its finished background until it is first saved here.
    const legacy = !hasArt && !docs.current[panelId] && !!design.backgroundFiles?.[panelId];
    if (!hasArt && !legacy) return null;
    const what = hasArt ? "art" : "preview";
    return `${PUBLIC_API}/v1/layouts/${design.id}/panels/${panelId}/${what}?w=${width}&v=${stamp}-${artVersion}`;
  }, [design, stamp, artVersion]);

  function switchPanel(panelId: string) {
    if (panelId === active) return;
    if (canvas.current && active) docs.current[active] = canvas.current.getDocument();
    setSel(null);
    setLayers([]);
    setCanvasReady(false);
    setBg(docs.current[panelId]?.bg ?? "#ffffff");
    setActive(panelId);
  }

  const fail = (e: unknown, fallback: string) => setMsg({ ok: false, text: e instanceof ApiError ? e.message : fallback });

  /* ---------- saving ---------- */

  async function save(): Promise<boolean> {
    if (!design || !product || !canEdit) return false;
    setBusy("Saving…");
    setMsg(null);
    try {
      if (canvas.current && active) docs.current[active] = canvas.current.getDocument();

      const document: Record<string, PanelDocument> = {};
      const regions: Record<string, Region[]> = {};
      for (const p of product.panels) {
        const d = docs.current[p];
        if (d) { document[p] = d; regions[p] = regionsFromObjects(d.objects as SavedObject[]); }
      }
      await api("PUT", `/admin/layouts/${design.id}/design`, { name: name.trim(), document, regions });

      // The server may have kept an old background as artwork, so ask again before drawing.
      const fresh = await api<StudioDesign>("GET", `/admin/layouts/${design.id}`);
      const toRender = specs.filter((s) => dirty.has(s.id) || !fresh.backgroundFiles?.[s.id]);
      let n = 0;
      for (const s of toRender) {
        n += 1;
        setBusy(`Rendering ${s.label} (${n} of ${toRender.length})…`);
        const hasArt = !!fresh.artFiles?.[s.id];
        const art = hasArt ? `${PUBLIC_API}/v1/layouts/${design.id}/panels/${s.id}/art?w=2400&v=${stamp}-${artVersion}-s${n}` : null;
        const png = await renderPanelPng(s, document[s.id] ?? emptyDocument(), art);
        await upload("PUT", `/admin/layouts/${design.id}/background/${s.id}`, png, `${s.id}.png`);
      }
      setDirty(new Set());
      try { localStorage.removeItem(`studio-draft:${design.id}`); } catch { /* nothing to remove */ }
      await reload();
      setMsg({ ok: true, text: "Saved." });
      return true;
    } catch (e) {
      fail(e, "Could not save. Your work is still on screen, so try again.");
      return false;
    } finally {
      setBusy(null);
    }
  }

  /* ---------- publish / take offline ---------- */

  async function step(path: string, body: unknown, done: string): Promise<boolean> {
    if (!design) return false;
    setBusy("Working…");
    setDialogError("");
    try {
      await api("POST", `/admin/layouts/${design.id}/${path}`, body);
      await reload();
      setMsg({ ok: true, text: done });
      return true;
    } catch (e) {
      const text = e instanceof ApiError ? e.message : "Something went wrong.";
      setDialogError(text);
      setMsg({ ok: false, text });
      return false;
    } finally {
      setBusy(null);
    }
  }

  /** What the print check looks at: every panel as it is now, including ones not opened this session. */
  function currentIssues(): PreflightIssue[] {
    if (canvas.current && active) docs.current[active] = canvas.current.getDocument();
    const art: Record<string, boolean> = {};
    for (const k of Object.keys(design?.artFiles ?? {})) art[k] = true;
    return runPreflight(specs, docs.current, art);
  }

  function printCheck() {
    setCheck({ issues: currentIssues(), intent: "check" });
  }

  function startSubmit() {
    const issues = currentIssues();
    if (issues.length === 0) void submit();
    else setCheck({ issues, intent: "submit" });
  }

  function restoreDraft() {
    if (!recovered) return;
    docs.current = { ...recovered.docs };
    setName(recovered.name);
    setDirty(new Set(Object.keys(recovered.docs)));
    if (active) setBg(docs.current[active]?.bg ?? "#ffffff");
    setCanvasReady(false);
    setCanvasKey((k) => k + 1);
    setRecovered(null);
  }

  function discardDraft() {
    try { localStorage.removeItem(`studio-draft:${design!.id}`); } catch { /* nothing to remove */ }
    setRecovered(null);
  }

  async function replacePicture(file: File) {
    if (!design) return;
    setBusy("Replacing picture…");
    setMsg(null);
    try {
      const r = await upload<{ name: string }>("POST", `/admin/layouts/${design.id}/assets`, file, file.name);
      await canvas.current?.replaceImage(`${PUBLIC_API}/v1/layouts/${design.id}/assets/${r.name}`);
    } catch (e) {
      fail(e, "Could not use that picture.");
    } finally {
      setBusy(null);
      if (replaceInput.current) replaceInput.current.value = "";
    }
  }

  async function submit() {
    if (isDirty && !(await save())) return;
    await step("submit", {}, "Submitted. The admin will review it and you will see the answer here.");
  }

  async function savePrice(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const minor = (k: string) => Math.round(Number(f.get(k) || 0) * 100);
    setBusy("Saving price…");
    setMsg(null);
    try {
      await api("PUT", `/admin/layouts/${design!.id}/price`, { US: { amount: minor("priceUS") } });
      await reload();
      setMsg({ ok: true, text: "Price saved." });
    } catch (err) {
      fail(err, "Could not save the price.");
    } finally {
      setBusy(null);
    }
  }

  async function duplicate() {
    if (!design) return;
    setBusy("Copying…");
    try {
      const copy = await api<StudioDesign>("POST", `/admin/layouts/${design.id}/duplicate`, {});
      router.push(`/studio/${copy.id}`);
    } catch (e) {
      fail(e, "Could not make a copy.");
      setBusy(null);
    }
  }

  async function remove() {
    if (!design) return;
    setBusy("Deleting…");
    setDialogError("");
    try {
      await api("DELETE", `/admin/layouts/${design.id}`);
      router.push("/studio");
    } catch (e) {
      setDialogError(e instanceof ApiError ? e.message : "Could not delete.");
      setBusy(null);
    }
  }

  /* ---------- uploads ---------- */

  async function addPhoto(file: File) {
    if (!design) return;
    setBusy("Adding photo…");
    setMsg(null);
    try {
      const r = await upload<{ name: string }>("POST", `/admin/layouts/${design.id}/assets`, file, file.name);
      await canvas.current?.addImage(`${PUBLIC_API}/v1/layouts/${design.id}/assets/${r.name}`);
    } catch (e) {
      fail(e, "Could not add that photo.");
    } finally {
      setBusy(null);
      if (photoInput.current) photoInput.current.value = "";
    }
  }

  async function addArt(file: File) {
    if (!design || !active) return;
    setBusy("Uploading artwork…");
    setMsg(null);
    try {
      await upload("PUT", `/admin/layouts/${design.id}/art/${active}`, file, file.name);
      setDirty((prev) => new Set(prev).add(active));
      setArtVersion((v) => v + 1);
      await reload();
    } catch (e) {
      fail(e, "Could not use that file.");
    } finally {
      setBusy(null);
      if (artInput.current) artInput.current.value = "";
    }
  }

  async function addArtFromPdf(file: File) {
    if (!design) return;
    setBusy("Uploading PDF…");
    setMsg(null);
    try {
      const r = await upload<{ panels: string[] }>("POST", `/admin/layouts/${design.id}/art-pdf`, file, file.name);
      setDirty((prev) => new Set([...prev, ...r.panels]));
      setArtVersion((v) => v + 1);
      await reload();
      setMsg({ ok: true, text: `Used ${r.panels.length} page${r.panels.length === 1 ? "" : "s"} as artwork, in panel order.` });
    } catch (e) {
      fail(e, "Could not use that PDF.");
    } finally {
      setBusy(null);
      if (pdfInput.current) pdfInput.current.value = "";
    }
  }

  async function uploadCover(file: File) {
    if (!design) return;
    setBusy("Uploading showcase image…");
    setMsg(null);
    try {
      await upload("PUT", `/admin/layouts/${design.id}/cover`, file, file.name);
      setArtVersion((v) => v + 1);
      await reload();
      setMsg({ ok: true, text: "Showcase image saved. Customers see it on the listings." });
    } catch (e) {
      fail(e, "Could not use that image.");
    } finally {
      setBusy(null);
      if (coverInput.current) coverInput.current.value = "";
    }
  }

  async function removeCover() {
    if (!design) return;
    setBusy("Removing showcase image…");
    try {
      await api("DELETE", `/admin/layouts/${design.id}/cover`);
      setArtVersion((v) => v + 1);
      await reload();
    } catch (e) {
      fail(e, "Could not remove the showcase image.");
    } finally {
      setBusy(null);
    }
  }

  async function removeArt() {
    if (!design || !active) return;
    setBusy("Removing artwork…");
    try {
      await api("DELETE", `/admin/layouts/${design.id}/art/${active}`);
      setDirty((prev) => new Set(prev).add(active));
      setArtVersion((v) => v + 1);
      await reload();
    } catch (e) {
      fail(e, "Could not remove the artwork.");
    } finally {
      setBusy(null);
    }
  }

  const saveRef = useRef<() => void>(() => {});
  saveRef.current = () => { if (canEdit && isDirty && busy === null) void save(); };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") { e.preventDefault(); saveRef.current(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  if (error) return <p role="alert" style={{ color: "var(--color-error)" }}>{error}</p>;
  if (!design || !product || !spec || !active) return <p className="text-muted" role="status">Loading the studio…</p>;

  const st = design.status;
  const statusTone = TONE[st];
  const canPrice = isManager && (st === "APPROVED" || st === "UNPUBLISHED" || st === "PUBLISHED");
  const canPublish = isManager && (st === "APPROVED" || st === "UNPUBLISHED");
  const hasValidPrice = typeof design.price?.US?.amount === "number" && design.price.US.amount > 0;
  const canDelete = isManager ? st !== "PUBLISHED" : isOwner && (st === "DRAFT" || st === "CHANGES_REQUESTED");
  const hasArt = !!design.artFiles?.[active];
  const customerAreas = Object.values(design.regions ?? {}).reduce((n, r) => n + r.length, 0);
  const btn = busy !== null;

  return (
    <>
      <Link href="/studio" className="text-sm text-muted hover:text-ink">← Design studio</Link>

      {/* Title bar */}
      <div className="mt-2 flex flex-wrap items-center gap-3">
        <label className="sr-only" htmlFor="design-name">Design name</label>
        <input
          id="design-name" className="field !w-auto min-w-64 flex-1 font-heading text-2xl font-semibold" value={name} maxLength={80}
          readOnly={!canEdit} onChange={(e) => setName(e.target.value)}
        />
        <span className="rounded-full border px-3 py-1 text-sm font-medium" style={{ color: statusTone, borderColor: statusTone }}>
          {TEMPLATE_STATUS_LABEL[st]}{design.version > 1 ? ` · v${design.version}` : ""}
        </span>
        <span className="text-sm text-muted" aria-live="polite">{canEdit ? (isDirty ? "Unsaved changes" : "All changes saved") : "View only"}</span>
      </div>
      <p className="mt-1 text-sm text-muted">
        {product.name} · {design.author ? `by ${design.author.name}` : "no owner"} · {customerAreas} customer {customerAreas === 1 ? "area" : "areas"}
      </p>

      {(st === "CHANGES_REQUESTED" || st === "REJECTED") && design.reviewNote && (
        <p role="status" className="mt-3 rounded-[var(--radius-sm)] border-2 p-3 text-sm" style={{ borderColor: statusTone }}>
          <b>{st === "REJECTED" ? "Rejected:" : "Changes requested:"}</b> {design.reviewNote}
        </p>
      )}
      {!canEdit && (
        <p role="status" className="mt-3 rounded-[var(--radius-sm)] border border-border bg-surface p-3 text-sm">
          {st === "SUBMITTED" ? (isManager ? "Waiting for your review. Approve it, ask for changes, or reject it." : "Waiting for the admin to review it. You can withdraw it to keep editing.")
            : st === "PUBLISHED" ? "This template is live. Take it offline to edit it."
            : st === "ARCHIVED" ? "This template is archived. Duplicate it to make a new one."
            : st === "APPROVED" ? (isManager ? "Approved. Set the price, then publish it." : "Approved. The admin will price and publish it.")
            : "You are looking at this template. Only its owner or the admin can change it."}
        </p>
      )}
      {msg && <p role={msg.ok ? "status" : "alert"} className="mt-3 text-sm" style={{ color: msg.ok ? "var(--color-success)" : "var(--color-error)" }}>{msg.text}</p>}
      {busy && <p role="status" className="mt-3 text-sm text-muted">{busy}</p>}
      {recovered && (
        <p role="status" className="mt-3 flex flex-wrap items-center gap-2 rounded-[var(--radius-sm)] border-2 p-3 text-sm" style={{ borderColor: "var(--color-info)" }}>
          <span>Unsaved work from {new Date(recovered.at).toLocaleString()} was found on this computer.</span>
          <button className="btn btn-secondary btn-sm" onClick={restoreDraft}>Restore it</button>
          <button className="btn btn-ghost btn-sm" onClick={discardDraft}>Discard</button>
        </p>
      )}

      {/* Actions */}
      <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="Design actions">
        {canEdit && <button className="btn btn-primary" disabled={btn || !isDirty} onClick={() => void save()}>Save</button>}
        {canSubmit && <button className="btn btn-secondary" disabled={btn} onClick={startSubmit}>{isDirty ? "Save and submit for review" : "Submit for review"}</button>}
        {canEdit && <button className="btn btn-ghost" disabled={btn || !canvasReady} onClick={printCheck}>Print check</button>}
        {st === "SUBMITTED" && (isOwner || isManager) && <button className="btn btn-secondary" disabled={btn} onClick={() => void step("withdraw", {}, "Withdrawn. You can edit it again.")}>Withdraw</button>}
        {isManager && st === "SUBMITTED" && <button className="btn btn-primary" disabled={btn} onClick={() => void step("review", { decision: "approve" }, "Approved. Now set the price and publish it.")}>Approve</button>}
        {isManager && st === "SUBMITTED" && <button className="btn btn-secondary" disabled={btn} onClick={() => { setDialogError(""); setPending("changes"); }}>Request changes</button>}
        {isManager && st === "SUBMITTED" && <button className="btn btn-ghost" disabled={btn} onClick={() => { setDialogError(""); setPending("reject"); }}>Reject</button>}
        {canPublish && <button className="btn btn-primary" disabled={btn || !hasValidPrice} title={hasValidPrice ? undefined : "Set the USD price first"} onClick={() => { setDialogError(""); setPending("publish"); }}>Publish</button>}
        {isManager && st === "PUBLISHED" && <button className="btn btn-secondary" disabled={btn} onClick={() => { setDialogError(""); setPending("offline"); }}>Take offline</button>}
        {isManager && st !== "PUBLISHED" && st !== "ARCHIVED" && <button className="btn btn-ghost" disabled={btn} onClick={() => { setDialogError(""); setPending("archive"); }}>Archive</button>}
        {canAuthor && <button className="btn btn-ghost" disabled={btn || isDirty} onClick={() => void duplicate()}>Duplicate</button>}
        {canDelete && <button className="btn btn-danger" disabled={btn} onClick={() => { setDialogError(""); setPending("delete"); }}>Delete</button>}
      </div>

      {canPrice && (
        <form onSubmit={(e) => void savePrice(e)} className="card mt-4 grid max-w-xl items-end gap-3 p-4 sm:grid-cols-[1fr_auto]" aria-label="Selling price">
          <div>
            <label htmlFor="priceUS" className="text-sm font-medium">Price per card (US$)</label>
            <input
              id="priceUS"
              name="priceUS"
              type="number"
              step="0.01"
              min="0.01"
              required
              className="field mt-1"
              defaultValue={design.price?.US ? design.price.US.amount / 100 : ""}
              key={`us-${design.price?.US?.amount ?? "none"}`}
            />
          </div>
          <button className="btn btn-secondary" disabled={btn}>Save price</button>
          <p className="text-xs text-muted sm:col-span-2">Customers pay this for each card, plus any paper extra and Premium fee. Set it before publishing.</p>
        </form>
      )}

      {/* Panel tabs */}
      <div role="tablist" aria-label="Card panels" className="mt-5 flex flex-wrap gap-2">
        {specs.map((s) => (
          <button key={s.id} role="tab" aria-selected={s.id === active} className={`btn btn-sm ${s.id === active ? "btn-primary" : "btn-ghost"}`} onClick={() => switchPanel(s.id)}>
            {s.label}{dirty.has(s.id) ? " •" : ""}
          </button>
        ))}
      </div>

      <div className="mt-3 grid gap-4 xl:grid-cols-[200px_minmax(0,1fr)_290px]">
        {/* Tools */}
        <aside className="order-2 space-y-4 xl:order-1" aria-label="Tools">
          {canEdit && (
            <>
              <section className="card p-3">
                <h2 className="text-sm font-semibold">Add to the card</h2>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  <button className="btn btn-secondary btn-sm" disabled={!canvasReady} onClick={() => canvas.current?.addText()}>Text</button>
                  <button className="btn btn-secondary btn-sm" disabled={!canvasReady} onClick={() => canvas.current?.addShape("rect")}>Rectangle</button>
                  <button className="btn btn-secondary btn-sm" disabled={!canvasReady} onClick={() => canvas.current?.addShape("circle")}>Circle</button>
                  <button className="btn btn-secondary btn-sm" disabled={!canvasReady} onClick={() => canvas.current?.addShape("triangle")}>Triangle</button>
                  <button className="btn btn-secondary btn-sm" disabled={!canvasReady} onClick={() => canvas.current?.addShape("line")}>Line</button>
                  <button className="btn btn-secondary btn-sm" disabled={btn || !canvasReady} onClick={() => photoInput.current?.click()}>Photo</button>
                </div>
                <input ref={replaceInput} type="file" accept="image/jpeg,image/png" className="sr-only" aria-label="Replace the selected picture" onChange={(e) => { const f = e.target.files?.[0]; if (f) void replacePicture(f); }} />
                <input ref={photoInput} type="file" accept="image/jpeg,image/png" className="sr-only" aria-label="Add a photo (JPG or PNG)" onChange={(e) => { const f = e.target.files?.[0]; if (f) void addPhoto(f); }} />
              </section>

              <section className="card p-3">
                <h2 className="text-sm font-semibold">Customer can change</h2>
                <p className="mt-1 text-xs text-muted">Everything else is fixed and printed as part of the card.</p>
                <div className="mt-2 grid gap-2">
                  <button className="btn btn-secondary btn-sm" disabled={!canvasReady} onClick={() => canvas.current?.addCustomerText()}>Editable text</button>
                  <button className="btn btn-secondary btn-sm" disabled={!canvasReady} onClick={() => canvas.current?.addPhotoArea()}>Photo area</button>
                </div>
              </section>

              <section className="card p-3">
                <h2 className="text-sm font-semibold">This panel</h2>
                <label className="mt-2 block text-sm">Background colour
                  <input type="color" className="field mt-1 h-10" value={bg} onChange={(e) => { setBg(e.target.value); canvas.current?.setBackground(e.target.value); }} />
                </label>
                <p className="mt-3 text-sm font-medium">Artwork</p>
                <p className="text-xs text-muted">A PDF, JPG or PNG that sits under everything.</p>
                <div className="mt-2 grid gap-2">
                  <button className="btn btn-secondary btn-sm" disabled={btn} onClick={() => artInput.current?.click()}>{hasArt ? "Replace artwork" : "Upload artwork"}</button>
                  {hasArt && <button className="btn btn-ghost btn-sm" disabled={btn} onClick={() => void removeArt()}>Remove artwork</button>}
                  {specs.length > 1 && <button className="btn btn-ghost btn-sm" disabled={btn} onClick={() => pdfInput.current?.click()}>One PDF for all panels</button>}
                </div>
                <input ref={artInput} type="file" accept="image/jpeg,image/png,application/pdf" className="sr-only" aria-label="Upload artwork (PDF, JPG or PNG)" onChange={(e) => { const f = e.target.files?.[0]; if (f) void addArt(f); }} />
                <input ref={pdfInput} type="file" accept="application/pdf" className="sr-only" aria-label="Upload one PDF for all panels" onChange={(e) => { const f = e.target.files?.[0]; if (f) void addArtFromPdf(f); }} />

                <p className="mt-4 text-sm font-medium">Showcase image</p>
                <p className="text-xs text-muted">A catchy photo of this card shown on the shop listings. Optional; the front of the card is used if you skip it.</p>
                {design.hasCover && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img crossOrigin="use-credentials" src={`${PUBLIC_API}/v1/layouts/${design.id}/cover?w=240&v=${artVersion}`} alt="Showcase image" className="mt-2 w-full max-w-48 rounded-sm border border-border" />
                )}
                <div className="mt-2 grid gap-2">
                  <button className="btn btn-secondary btn-sm" disabled={btn} onClick={() => coverInput.current?.click()}>{design.hasCover ? "Replace showcase image" : "Upload showcase image"}</button>
                  {design.hasCover && <button className="btn btn-ghost btn-sm" disabled={btn} onClick={() => void removeCover()}>Remove showcase image</button>}
                </div>
                <input ref={coverInput} type="file" accept="image/jpeg,image/png" className="sr-only" aria-label="Upload a showcase image (JPG or PNG)" onChange={(e) => { const f = e.target.files?.[0]; if (f) void uploadCover(f); }} />
              </section>
            </>
          )}

          <section className="card p-3">
            <label className="flex items-center gap-2 text-sm font-medium">
              <input type="checkbox" checked={guides} onChange={(e) => setGuides(e.target.checked)} /> Show guides
            </label>
            <p className="mt-1 text-xs text-muted">
              <span style={{ color: "rgb(200,40,30)" }}>Red</span>: where the card is cut. <span style={{ color: "rgb(30,123,75)" }}>Green</span>: keep important things inside it. Guides never print.
            </p>
            <p className="mt-2 text-xs text-muted"><span style={{ color: "var(--color-info)" }}>Blue dashes</span> mark what the customer can change.</p>
            {canEdit && <p className="mt-2 text-xs text-muted">Shortcuts: Ctrl+Z / Ctrl+Y undo and redo, Ctrl+D duplicate, Ctrl+G group, Ctrl+Shift+G ungroup, arrows nudge, Delete removes, Ctrl+S saves.</p>}
          </section>
        </aside>

        {/* Canvas */}
        <div className="order-1 min-w-0 xl:order-2">
          <div className="mb-2 flex flex-wrap items-center gap-2">
            {canEdit && (
              <>
                <button className="btn btn-ghost btn-sm" disabled={!history.canUndo} onClick={() => canvas.current?.undo()}>Undo</button>
                <button className="btn btn-ghost btn-sm" disabled={!history.canRedo} onClick={() => canvas.current?.redo()}>Redo</button>
              </>
            )}
            <span className="ml-auto flex items-center gap-1" role="group" aria-label="Zoom">
              <button className="btn btn-ghost btn-sm" aria-label="Zoom out" onClick={() => canvas.current?.zoomBy(0.8)}>−</button>
              <span className="w-12 text-center text-sm" aria-live="polite">{zoom}%</span>
              <button className="btn btn-ghost btn-sm" aria-label="Zoom in" onClick={() => canvas.current?.zoomBy(1.25)}>+</button>
              <button className="btn btn-ghost btn-sm" onClick={() => canvas.current?.zoomFit()}>Fit</button>
            </span>
            <label className="flex items-center gap-1 text-sm"><input type="checkbox" checked={rulers} onChange={(e) => setRulers(e.target.checked)} /> Rulers</label>
          </div>
          <DesignCanvas
            key={`${design.id}:${active}:${canvasKey}`}
            ref={canvas}
            spec={spec}
            initial={docs.current[active] ?? null}
            artUrl={artSrc(active, 1400)}
            readOnly={!canEdit}
            showGuides={guides}
            showRulers={rulers}
            onZoom={setZoom}
            onSelect={setSel}
            onLayers={setLayers}
            onChange={markDirty}
            onHistory={setHistory}
            onReady={() => setCanvasReady(true)}
          />
          {canEdit && layers.length === 0 && !hasArt && (
            <p className="mt-3 text-sm text-muted">
              Start by uploading artwork, or add text and shapes from the left. Mark any text or photo area the customer should change.
            </p>
          )}
        </div>

        {/* Properties */}
        <div className="order-3 min-w-0 xl:order-3">
          <Properties
            sel={sel}
            layers={layers}
            readOnly={!canEdit}
            onPatch={(p: EditPatch) => canvas.current?.patch(p)}
            onSelect={(layerId) => canvas.current?.selectById(layerId)}
            onDelete={() => canvas.current?.deleteSelected()}
            onDuplicate={() => void canvas.current?.duplicateSelected()}
            onLayer={(d) => canvas.current?.layer(d)}
            onFlip={(axis) => canvas.current?.flip(axis)}
            onFit={(mode) => canvas.current?.fitSelected(mode)}
            onAlign={(mode) => canvas.current?.align(mode)}
            onDistribute={(axis) => canvas.current?.distribute(axis)}
            onGroup={() => { const why = canvas.current?.group(); if (why) setMsg({ ok: false, text: why }); }}
            onUngroup={() => canvas.current?.ungroup()}
            onReplaceImage={() => replaceInput.current?.click()}
            onLayerFlag={(layerId, flag, value) => canvas.current?.setLayerFlag(layerId, flag, value)}
          />
        </div>
      </div>

      <Dialog open={check !== null} title={check?.intent === "submit" ? "Before you submit" : "Print check"} onClose={() => setCheck(null)}>
        {check && (
          <>
            {check.issues.length === 0 ? (
              <p className="text-sm">No problems found. This design looks ready to print.</p>
            ) : (
              <ul className="space-y-2 text-sm">
                {check.issues.map((i, n) => (
                  <li key={n} style={{ color: i.level === "error" ? "var(--color-error)" : undefined }}>
                    <b>{i.level === "error" ? "Fix: " : "Check: "}</b>{i.panel === "all" ? "" : `${i.panel}: `}{i.text}
                  </li>
                ))}
              </ul>
            )}
            <div className="mt-4 flex justify-end gap-2">
              <button className="btn btn-ghost" onClick={() => setCheck(null)}>{check.intent === "submit" ? "Go back and fix" : "Close"}</button>
              {check.intent === "submit" && !check.issues.some((i) => i.level === "error") && (
                <button className="btn btn-primary" onClick={() => { setCheck(null); void submit(); }}>Submit anyway</button>
              )}
            </div>
          </>
        )}
      </Dialog>
      <ConfirmDialog
        open={pending === "publish"}
        title="Publish this template?"
        confirmLabel="Publish"
        busy={btn}
        error={dialogError}
        onClose={() => setPending(null)}
        onConfirm={async () => { if (await step("publish", {}, "Published. Customers can now use it.")) setPending(null); }}
      >
        Customers will be able to start a card from it straight away, at the price you set.
      </ConfirmDialog>
      <ConfirmDialog
        open={pending === "offline"}
        title="Take this template offline?"
        confirmLabel="Take offline"
        busy={btn}
        error={dialogError}
        onClose={() => setPending(null)}
        onConfirm={async () => { if (await step("unpublish", {}, "Taken offline. Customers can no longer start from it.")) setPending(null); }}
      >
        Cards customers already started or ordered are not affected.
      </ConfirmDialog>
      <ConfirmDialog
        open={pending === "archive"}
        title={`Archive "${design.name}"?`}
        confirmLabel="Archive"
        busy={btn}
        error={dialogError}
        onClose={() => setPending(null)}
        onConfirm={async () => { if (await step("archive", {}, "Archived.")) setPending(null); }}
      >
        It leaves your lists and the storefront, but orders that used it keep working. You can duplicate it later.
      </ConfirmDialog>
      <NoteDialog
        open={pending === "changes"}
        title="Ask for changes"
        description="The designer sees this note on their template, fixes it and submits it again."
        label="What needs to change?"
        required
        confirmLabel="Send back"
        busy={btn}
        error={dialogError}
        onClose={() => setPending(null)}
        onConfirm={async (note) => { if (await step("review", { decision: "request_changes", note }, "Sent back to the designer.")) setPending(null); }}
      />
      <NoteDialog
        open={pending === "reject"}
        title="Reject this template"
        description="The designer sees the reason. A rejected template is not resubmitted; they can duplicate it and start again."
        label="Why is it rejected?"
        required
        confirmLabel="Reject"
        busy={btn}
        error={dialogError}
        onClose={() => setPending(null)}
        onConfirm={async (note) => { if (await step("review", { decision: "reject", note }, "Rejected.")) setPending(null); }}
      />
      <ConfirmDialog
        open={pending === "delete"}
        title={`Delete "${design.name}"?`}
        confirmLabel="Delete template"
        danger
        busy={btn}
        error={dialogError}
        onClose={() => setPending(null)}
        onConfirm={remove}
      >
        This cannot be undone. A template that customers have already used cannot be deleted; archive it instead.
      </ConfirmDialog>
    </>
  );
}

export default function StudioWorkspacePage() {
  return (
    <Shell admin>
      <Workspace />
    </Shell>
  );
}
