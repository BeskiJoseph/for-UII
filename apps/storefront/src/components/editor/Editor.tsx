"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Canvas,
  Circle,
  FabricImage,
  FabricObject,
  Path,
  Rect,
  StaticCanvas,
  Textbox,
} from "fabric";
import { brand, type Product, type Template } from "@magicalmails/configuration";
import { api, PUBLIC_API } from "@/lib/api";
import { breakPct } from "@/lib/pricing";
import { PrintOptionsFields, usePrintOptions } from "./PrintOptions";
import { useSession } from "@/lib/session";
import { MAX_QTY } from "@/lib/store";
import { useMarketFormat } from "@/components/Price";
import { editorFonts } from "./fonts";
import { panelSpecs, PX_PER_MM, type PanelSpec } from "./geometry";
import { prepareImage, ImageError, ACCEPTED_IMAGE_TYPES, staticCanvasToBlob } from "./images";
import { stickerLabels, stickerPaths, type StickerKind } from "./shapes";

type PanelJson = Record<string, unknown>;
type SavedDesign = { v: 1; productSlug: string; templateSlug: string; panels: Record<string, PanelJson> };

type Selection = {
  kind: "text" | "image" | "shape" | null;
  fill: string;
  fontFamily: string;
  fontSizePt: number;
  textAlign: string;
  bold: boolean;
  italic: boolean;
};
const NO_SELECTION: Selection = { kind: null, fill: "#1f2430", fontFamily: editorFonts[0].family, fontSizePt: 24, textAlign: "center", bold: false, italic: false };

const PT_TO_PX = (25.4 / 72) * PX_PER_MM; // 1 pt in design px
const DRAFT_PREFIX = "magicalmails-design-";
const MIN_DPI = 150;

function kindOf(o: FabricObject | undefined): Selection["kind"] {
  if (!o) return null;
  if (o.type === "textbox" || o.type === "i-text" || o.type === "text") return "text";
  if (o.type === "image") return "image";
  return "shape";
}

function buildTemplate(canvas: Canvas, spec: PanelSpec, t: Template | null | undefined) {
  if (!t) return;
  canvas.backgroundColor = t.colors.bg;
  const w = spec.width;
  const h = spec.height;
  // Fabric 7 positions objects by their centre (originX/originY default to "center"), so left/top below are centres.
  canvas.add(
    new Circle({ left: w * 0.86, top: w * 0.12, radius: w * 0.34, fill: t.colors.accent, opacity: 0.9 }),
    new Circle({ left: w * 0.02, top: h - w * 0.02, radius: w * 0.26, fill: t.colors.accent, opacity: 0.35 }),
  );
  const margin = spec.bleed + spec.safe;
  const headline = new Textbox(t.headline, {
    left: margin,
    top: h * 0.45,
    originX: "left",
    originY: "top",
    width: w - margin * 2,
    fontFamily: editorFonts[0].family,
    fontSize: Math.round(w * 0.11),
    fontWeight: "600",
    fill: t.colors.fg,
    textAlign: "left",
    splitByGrapheme: true,
  });
  canvas.add(headline);
}

/** The company website line printed under the brand name on the back of a blank card. */
const COMPANY_WEBSITE = "magicalmails.com";

/** The panel that carries the company block: a flat card's "back", or a folded card's "outside-back". */
function backPanelId(panels: string[]): string | null {
  if (panels.includes("back")) return "back";
  if (panels.includes("outside-back")) return "outside-back";
  return null;
}

/**
 * Adds the fixed Magical Mails company block to the bottom of a blank card's back panel. It is:
 *  - locked, non-selectable and non-evented, so the customer cannot move, edit or delete it,
 *  - marked `excludeFromExport` so it never enters the saved design JSON or the undo history,
 *  - drawn LAST (on top), so no customer art can ever cover it.
 * Call it on the live canvas after loading a panel, and on the render canvases for proofs/print.
 */
function addCompanyBlock(sc: Canvas | StaticCanvas, spec: PanelSpec) {
  const bandH = Math.max(spec.safe * 2.4, spec.height * 0.085);
  const top = spec.height - spec.bleed - bandH;
  const band = new Rect({
    left: 0, top, width: spec.width, height: bandH + spec.bleed,
    originX: "left", originY: "top",
    fill: "rgba(255,255,255,0.86)",
    selectable: false, evented: false,
  });
  const label = new Textbox(`${brand.name}  ·  ${COMPANY_WEBSITE}`, {
    left: spec.width / 2, top: top + bandH / 2, width: spec.width - spec.bleed * 2,
    originX: "center", originY: "center",
    fontFamily: editorFonts[0].family,
    fontSize: Math.max(10, Math.round(bandH * 0.4)),
    fill: "#6b7280", textAlign: "center",
    selectable: false, evented: false,
  });
  // Keep both out of the exported/saved JSON and off the layers list.
  (band as unknown as { excludeFromExport: boolean }).excludeFromExport = true;
  (label as unknown as { excludeFromExport: boolean }).excludeFromExport = true;
  (band as unknown as { isCompanyBlock: boolean }).isCompanyBlock = true;
  (label as unknown as { isCompanyBlock: boolean }).isCompanyBlock = true;
  sc.add(band, label);
}

/** Renders a panel at print resolution (PNG). `multiplier` converts design px to 300 dpi pixels. */
async function renderPanelPng(json: PanelJson | undefined, spec: PanelSpec, multiplier: number, withCompanyBlock = false): Promise<Blob> {
  const el = document.createElement("canvas");
  const sc = new StaticCanvas(el, { width: spec.width, height: spec.height, backgroundColor: "#ffffff", enableRetinaScaling: false });
  try {
    if (json) await sc.loadFromJSON(json);
    if (withCompanyBlock) addCompanyBlock(sc, spec);
    sc.renderAll();
    return await staticCanvasToBlob(sc, multiplier, "png");
  } finally {
    await sc.dispose();
  }
}

/** Renders saved panel JSON to a picture without touching the live canvas (used for proofs and cart thumbnails). */
async function renderPanel(json: PanelJson | undefined, spec: PanelSpec, targetWidth: number, withCompanyBlock = false): Promise<string> {
  const el = document.createElement("canvas");
  const sc = new StaticCanvas(el, { width: spec.width, height: spec.height, backgroundColor: "#ffffff" });
  if (json) await sc.loadFromJSON(json);
  if (withCompanyBlock) addCompanyBlock(sc, spec);
  sc.renderAll();
  const url = sc.toDataURL({ format: "jpeg", quality: 0.85, multiplier: targetWidth / spec.width });
  await sc.dispose();
  return url;
}

export function Editor({
  product,
  template,
  templateSlug,
  draftId,
}: {
  product: Product;
  template: Template | null;
  templateSlug: string;
  draftId?: string;
}) {
  const specs = useMemo(() => panelSpecs(product), [product]);

  const canvasElRef = useRef<HTMLCanvasElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const fabricRef = useRef<Canvas | null>(null);
  const loadingRef = useRef(false);
  const activeRef = useRef(0);
  const panelsRef = useRef<Record<string, PanelJson>>({});
  const historyRef = useRef<Record<string, { stack: string[]; idx: number }>>({});
  const idRef = useRef<string>(draftId ?? "");
  const fileInputRef = useRef<HTMLInputElement>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const [ready, setReady] = useState(false);
  const [active, setActive] = useState(0);
  const [sel, setSel] = useState<Selection>(NO_SELECTION);
  const [flags, setFlags] = useState({ canUndo: false, canRedo: false });
  // Trim & safe guides are always shown — they are essential to designing a printable card, not optional.
  const guides = true;
  const [scale, setScale] = useState(1);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [status, setStatus] = useState("");
  const [saved, setSaved] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [bg, setBg] = useState("#ffffff");

  // Order options
  const print = usePrintOptions(product, product.prices);
  const paper = print.paper;
  const [finish, setFinish] = useState(product.finishes[0]!);
  const [qty, setQty] = useState(1);
  const [proofs, setProofs] = useState<{ label: string; url: string }[]>([]);
  const [confirmed, setConfirmed] = useState(false);
  const [added, setAdded] = useState(false);

  const [ordering, setOrdering] = useState("");
  const [orderError, setOrderError] = useState("");
  const { user, refreshCart } = useSession();
  const router = useRouter();
  const { market, format } = useMarketFormat();

  const spec = specs[active]!;

  /* ---------- helpers that read the live canvas ---------- */

  const readSelection = useCallback(() => {
    const c = fabricRef.current;
    const o = c?.getActiveObject();
    const kind = kindOf(o);
    if (!o || !kind) return setSel(NO_SELECTION);
    const t = o as Textbox;
    setSel({
      kind,
      fill: typeof o.fill === "string" ? o.fill : "#1f2430",
      fontFamily: kind === "text" ? String(t.fontFamily) : NO_SELECTION.fontFamily,
      fontSizePt: kind === "text" ? Math.round(((t.fontSize ?? 24) * (t.scaleY ?? 1)) / PT_TO_PX) : 24,
      textAlign: kind === "text" ? String(t.textAlign ?? "left") : "left",
      bold: kind === "text" && String(t.fontWeight) >= "600",
      italic: kind === "text" && t.fontStyle === "italic",
    });
  }, []);

  const computeWarnings = useCallback(() => {
    const c = fabricRef.current;
    if (!c) return;
    const s = specs[activeRef.current]!;
    const inset = s.bleed + s.safe;
    const out: string[] = [];
    for (const o of c.getObjects()) {
      if ((o as unknown as { isCompanyBlock?: boolean }).isCompanyBlock) continue; // our fixed block, not the customer's
      const k = kindOf(o);
      if (k !== "text" && k !== "image") continue;
      const r = o.getBoundingRect();
      if (k === "text" && (r.left < inset - 1 || r.top < inset - 1 || r.left + r.width > s.width - inset + 1 || r.top + r.height > s.height - inset + 1)) {
        out.push("Some text is outside the safe area and could be trimmed off.");
      }
      if (k === "image") {
        const img = o as FabricImage;
        const widthIn = img.getScaledWidth() / PX_PER_MM / 25.4;
        const dpi = widthIn > 0 ? Math.round(img.getElement().width / widthIn) : 999;
        if (dpi < MIN_DPI) out.push(`A photo looks low resolution (about ${dpi} dpi). It may print soft; try a larger original.`);
      }
    }
    setWarnings(Array.from(new Set(out)));
  }, [specs]);

  const refreshFlags = useCallback(() => {
    const h = historyRef.current[specs[activeRef.current]!.id];
    setFlags({ canUndo: !!h && h.idx > 0, canRedo: !!h && h.idx < h.stack.length - 1 });
  }, [specs]);

  const scheduleSave = useCallback(() => {
    setSaved("saving");
    clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => {
      const c = fabricRef.current;
      if (!c) return;
      panelsRef.current[specs[activeRef.current]!.id] = c.toObject() as PanelJson;
      if (!idRef.current) idRef.current = crypto.randomUUID();
      const payload: SavedDesign = { v: 1, productSlug: product.slug, templateSlug, panels: panelsRef.current };
      try {
        localStorage.setItem(DRAFT_PREFIX + idRef.current, JSON.stringify(payload));
        const url = new URL(window.location.href);
        if (url.searchParams.get("draft") !== idRef.current) {
          url.searchParams.set("draft", idRef.current);
          window.history.replaceState(null, "", url);
        }
        setSaved("saved");
      } catch {
        setSaved("error");
        setStatus("This browser has no room left to save your draft. Remove a large photo or add the card to your cart now.");
      }
    }, 900);
  }, [product.slug, specs, templateSlug]);

  const pushHistory = useCallback(() => {
    const c = fabricRef.current;
    if (!c || loadingRef.current) return;
    const id = specs[activeRef.current]!.id;
    const json = JSON.stringify(c.toObject());
    const h = (historyRef.current[id] ??= { stack: [], idx: -1 });
    if (h.stack[h.idx] === json) return;
    h.stack = h.stack.slice(0, h.idx + 1);
    h.stack.push(json);
    if (h.stack.length > 60) h.stack.shift();
    h.idx = h.stack.length - 1;
    refreshFlags();
    computeWarnings();
    scheduleSave();
  }, [computeWarnings, refreshFlags, scheduleSave, specs]);

  const loadJson = useCallback(
    async (json: PanelJson | string | null, s: PanelSpec) => {
      const c = fabricRef.current;
      if (!c) return;
      loadingRef.current = true;
      c.clear();
      c.backgroundColor = "#ffffff";
      if (json) await c.loadFromJSON(typeof json === "string" ? JSON.parse(json) : json);
      loadingRef.current = false;
      setBg(typeof c.backgroundColor === "string" ? c.backgroundColor : "#ffffff");
      // The back panel of a blank card always carries the fixed company block, re-added on every load
      // so it can never be removed via the layers list, Delete, or by loading a saved draft.
      if (s.id === backPanelId(specs.map((p) => p.id))) addCompanyBlock(c, s);
      c.requestRenderAll();
      activeRef.current = specs.indexOf(s);
      readSelection();
      computeWarnings();
    },
    [computeWarnings, readSelection, specs],
  );

  /* ---------- fit canvas to the stage ---------- */

  const fit = useCallback(() => {
    const c = fabricRef.current;
    const stage = stageRef.current;
    if (!c || !stage) return;
    const s = specs[activeRef.current]!;
    // Subtract stage internal padding (p-3 = 24px total horizontal padding)
    const maxW = Math.max(120, stage.clientWidth - 24);
    const maxH = Math.max(220, Math.min(window.innerHeight * 0.62, 700));
    const k = Math.min(maxW / s.width, maxH / s.height);
    c.setDimensions({ width: Math.round(s.width * k), height: Math.round(s.height * k) });
    c.setZoom(k);
    setScale(k);
  }, [specs]);

  /* ---------- mount ---------- */

  useEffect(() => {
    const el = canvasElRef.current;
    if (!el) return;
    let disposed = false;
    const first = specs[0]!;
    const c = new Canvas(el, {
      width: first.width,
      height: first.height,
      backgroundColor: "#ffffff",
      preserveObjectStacking: true,
      selectionColor: "rgba(29,95,168,0.12)",
    });
    fabricRef.current = c;

    // Load fonts first so text measures correctly.
    const fontsReady = Promise.all(editorFonts.map((f) => document.fonts.load(`16px "${f.family}"`).catch(() => [])));

    (async () => {
      await fontsReady;
      if (disposed) return;

      // Resume a saved draft, or start from the chosen template.
      let resumed: SavedDesign | null = null;
      if (draftId) {
        try {
          const raw = localStorage.getItem(DRAFT_PREFIX + draftId);
          const parsed = raw ? (JSON.parse(raw) as SavedDesign) : null;
          if (parsed?.v === 1 && parsed.productSlug === product.slug) resumed = parsed;
        } catch {
          /* ignore corrupt drafts */
        }
      }

      if (resumed) {
        panelsRef.current = resumed.panels;
        await loadJson(resumed.panels[first.id] ?? null, first);
      } else {
        const frontIndex = Math.max(0, specs.findIndex((s) => s.id === "front"));
        // Folded cards: template goes on the front panel; start on it.
        activeRef.current = frontIndex;
        setActive(frontIndex);
        loadingRef.current = true;
        buildTemplate(c, specs[frontIndex]!, template);
        loadingRef.current = false;
        setBg(typeof c.backgroundColor === "string" ? c.backgroundColor : "#ffffff");
      }
      if (disposed) return;
      fit();
      pushHistory();
      setSaved("idle");
      setReady(true);
    })();

    c.on("selection:created", readSelection);
    c.on("selection:updated", readSelection);
    c.on("selection:cleared", readSelection);
    c.on("object:added", pushHistory);
    c.on("object:removed", pushHistory);
    // Resizing TEXT must change the box width and font size, never leave a scale on it. A scaled textbox
    // corrupts characters while editing (text appears to delete itself), so we bake the scale in live.
    c.on("object:scaling", (e) => {
      const o = e.target as Textbox | undefined;
      if (!o || (o.type !== "textbox" && o.type !== "i-text" && o.type !== "text")) return;
      const newWidth = Math.max(20, (o.width ?? 0) * (o.scaleX ?? 1));
      const newSize = Math.max(6, (o.fontSize ?? 24) * (o.scaleY ?? 1));
      o.set({ width: newWidth, fontSize: newSize, scaleX: 1, scaleY: 1 });
    });
    c.on("object:modified", () => {
      readSelection();
      pushHistory();
    });
    c.on("text:editing:exited", pushHistory);

    const ro = new ResizeObserver(() => fit());
    if (stageRef.current) ro.observe(stageRef.current);

    return () => {
      disposed = true;
      ro.disconnect();
      clearTimeout(saveTimer.current);
      fabricRef.current = null;
      void c.dispose();
    };
    // Mount once per product/template/draft.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [product.slug, templateSlug, draftId]);

  useEffect(() => {
    fit();
  }, [active, fit]);

  /* ---------- panel switching ---------- */

  const switchPanel = useCallback(
    async (i: number) => {
      const c = fabricRef.current;
      if (!c || i === activeRef.current) return;
      panelsRef.current[specs[activeRef.current]!.id] = c.toObject() as PanelJson;
      c.discardActiveObject();
      const target = specs[i]!;
      activeRef.current = i;
      setActive(i);
      const hist = historyRef.current[target.id];
      await loadJson(hist ? hist.stack[hist.idx]! : (panelsRef.current[target.id] ?? null), target);
      if (!hist) pushHistory();
      refreshFlags();
      fit();
    },
    [fit, loadJson, pushHistory, refreshFlags, specs],
  );

  /* ---------- editing actions ---------- */

  const withActive = (fn: (o: FabricObject, c: Canvas) => void) => {
    const c = fabricRef.current;
    const o = c?.getActiveObject();
    if (!c || !o) return;
    fn(o, c);
    c.requestRenderAll();
    readSelection();
    pushHistory();
  };

  const addText = () => {
    const c = fabricRef.current;
    if (!c) return;
    const m = spec.bleed + spec.safe;
    const t = new Textbox("Your message", {
      // Top-left of the safe area, anchored by its top-left corner, so typing flows left-to-right
      // from where you'd expect — not from the middle of the card.
      left: m,
      top: m,
      originX: "left",
      originY: "top",
      width: spec.width - m * 2,
      fontFamily: editorFonts[0].family,
      fontSize: Math.round(24 * PT_TO_PX),
      fill: "#1f2430",
      textAlign: "left",
      // Wrap long text to the next line automatically at the box width (incl. long unbroken strings),
      // instead of running off the card and forcing the user to press Enter.
      splitByGrapheme: true,
    });
    c.add(t);
    c.setActiveObject(t);
    t.enterEditing();
    t.selectAll();
    c.requestRenderAll();
    readSelection();
  };

  const addSticker = (kind: StickerKind) => {
    const c = fabricRef.current;
    if (!c) return;
    const size = spec.width * 0.28;
    const p = new Path(stickerPaths[kind], {
      fill: kind === "leaf" || kind === "sun" ? "transparent" : "#b24a33",
      stroke: kind === "leaf" || kind === "sun" ? "#4f6f5c" : undefined,
      strokeWidth: kind === "leaf" || kind === "sun" ? 4 : 0,
      strokeLineCap: "round",
      objectCaching: true,
    });
    p.scaleToWidth(size);
    p.set({ left: spec.width / 2, top: spec.height / 2 });
    c.add(p);
    c.setActiveObject(p);
    c.requestRenderAll();
    readSelection();
  };

  const addShape = (shape: "rect" | "circle") => {
    const c = fabricRef.current;
    if (!c) return;
    const size = spec.width * 0.3;
    const o =
      shape === "rect"
        ? new Rect({ width: size, height: size, rx: 8, ry: 8, fill: "#e9a93b" })
        : new Circle({ radius: size / 2, fill: "#4f6f5c" });
    o.set({ left: spec.width / 2, top: spec.height / 2 });
    c.add(o);
    c.setActiveObject(o);
    c.requestRenderAll();
    readSelection();
  };

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    setStatus("");
    try {
      const img = await prepareImage(file);
      const c = fabricRef.current;
      if (!c) return;
      const fi = await FabricImage.fromURL(img.dataUrl);
      const targetW = spec.width - (spec.bleed + spec.safe) * 2;
      fi.scaleToWidth(Math.min(targetW, fi.width));
      fi.set({ left: spec.width / 2, top: spec.height * 0.15 + fi.getScaledHeight() / 2 });
      c.add(fi);
      c.setActiveObject(fi);
      c.requestRenderAll();
      readSelection();
      setStatus(`Added ${file.name}.`);
    } catch (e) {
      setStatus(e instanceof ImageError ? e.message : "Something went wrong adding that image.");
    }
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const removeSelected = () =>
    withActive((o, c) => {
      if ((o as Textbox).isEditing) return;
      c.remove(o);
      c.discardActiveObject();
    });

  const duplicate = () =>
    withActive((o, c) => {
      void o.clone().then((copy: FabricObject) => {
        copy.set({ left: (o.left ?? 0) + 24, top: (o.top ?? 0) + 24 });
        c.add(copy);
        c.setActiveObject(copy);
        c.requestRenderAll();
        readSelection();
      });
    });

  const undoRedo = async (dir: -1 | 1) => {
    const id = specs[activeRef.current]!.id;
    const h = historyRef.current[id];
    if (!h) return;
    const next = h.idx + dir;
    if (next < 0 || next >= h.stack.length) return;
    h.idx = next;
    await loadJson(h.stack[next]!, specs[activeRef.current]!);
    refreshFlags();
    scheduleSave();
  };

  const setBackground = (hex: string) => {
    const c = fabricRef.current;
    if (!c) return;
    c.backgroundColor = hex;
    setBg(hex);
    c.requestRenderAll();
    pushHistory();
  };

  /* ---------- keyboard ---------- */

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const c = fabricRef.current;
      const t = e.target as HTMLElement | null;
      if (!c || !t || ["INPUT", "SELECT", "TEXTAREA"].includes(t.tagName)) return;
      const o = c.getActiveObject();
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        void undoRedo(e.shiftKey ? 1 : -1);
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "y") {
        e.preventDefault();
        void undoRedo(1);
      } else if (o && !(o as Textbox).isEditing) {
        if (e.key === "Delete" || e.key === "Backspace") {
          e.preventDefault();
          removeSelected();
        } else if (e.key.startsWith("Arrow")) {
          e.preventDefault();
          const step = (e.shiftKey ? 5 : 1) * PX_PER_MM;
          o.set({
            left: (o.left ?? 0) + (e.key === "ArrowRight" ? step : e.key === "ArrowLeft" ? -step : 0),
            top: (o.top ?? 0) + (e.key === "ArrowDown" ? step : e.key === "ArrowUp" ? -step : 0),
          });
          o.setCoords();
          c.requestRenderAll();
          pushHistory();
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  /* ---------- proof + cart ---------- */

  const openProof = async () => {
    const c = fabricRef.current;
    if (!c) return;
    c.discardActiveObject();
    c.requestRenderAll();
    panelsRef.current[spec.id] = c.toObject() as PanelJson;
    setConfirmed(false);
    setAdded(false);
    const out = await Promise.all(
      specs.map(async (s) => ({ label: s.label, url: await renderPanel(panelsRef.current[s.id], s, 420, s.id === backPanelId(specs.map((p) => p.id))) })),
    );
    setProofs(out);
    dialogRef.current?.showModal();
  };

  /** Saves the draft immediately (used before leaving to sign in). */
  const saveNow = () => {
    const c = fabricRef.current;
    if (!c) return;
    panelsRef.current[specs[activeRef.current]!.id] = c.toObject() as PanelJson;
    if (!idRef.current) idRef.current = crypto.randomUUID();
    const payload: SavedDesign = { v: 1, productSlug: product.slug, templateSlug, panels: panelsRef.current };
    try {
      localStorage.setItem(DRAFT_PREFIX + idRef.current, JSON.stringify(payload));
    } catch {
      /* the sign-in redirect still works; the draft may be lost if storage is full */
    }
  };

  /** Saves the draft, then sends the visitor to sign in and brings them back to this exact design. */
  const goAuth = (where: "login" | "signup") => {
    saveNow();
    const back = `/design/${product.slug}?template=${templateSlug}&draft=${idRef.current}`;
    router.push(`/${where}?next=${encodeURIComponent(back)}`);
  };

  /** Uploads the design and its 300 dpi print images to the server, then adds it to the cart. */
  const addToCart = async () => {
    if (!print.priceAvailable || !confirmed || !user) return;
    setOrdering("Saving your design…");
    setOrderError("");
    let designId: string | null = null;
    try {
      const created = await api<{ id: string }>("POST", "/designs", {
        productSlug: product.slug,
        templateSlug,
        document: panelsRef.current,
      });
      designId = created.id;
      const mult = 300 / 25.4 / PX_PER_MM; // design px -> 300 dpi pixels
      for (let i = 0; i < specs.length; i++) {
        const s = specs[i]!;
        setOrdering(`Preparing print file ${i + 1} of ${specs.length}…`);
        const blob = await renderPanelPng(panelsRef.current[s.id], s, mult, s.id === backPanelId(specs.map((p) => p.id)));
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

  const trim = { l: spec.bleed / spec.width, t: spec.bleed / spec.height };
  const safe = { l: (spec.bleed + spec.safe) / spec.width, t: (spec.bleed + spec.safe) / spec.height };
  const isText = sel.kind === "text";

  return (
    <div className="mx-auto max-w-[1400px] px-3 py-4 md:px-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <Link href={`/cards/${product.slug}`} className="text-sm text-muted hover:text-ink">← {product.name}</Link>
          <h1 className="text-2xl font-semibold md:text-3xl">Design studio</h1>
        </div>
        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
          <span role="status" aria-live="polite" className="text-xs sm:text-sm text-muted">
            {saved === "saving" ? "Saving…" : saved === "saved" ? "Draft saved on this device" : saved === "error" ? "Not saved" : ""}
          </span>
          <button className="btn btn-ghost btn-sm sm:min-h-[44px]" onClick={() => void undoRedo(-1)} disabled={!flags.canUndo}>Undo</button>
          <button className="btn btn-ghost btn-sm sm:min-h-[44px]" onClick={() => void undoRedo(1)} disabled={!flags.canRedo}>Redo</button>
          <button className="btn btn-primary btn-sm sm:min-h-[44px]" onClick={() => void openProof()} disabled={!ready}>Review &amp; order</button>
        </div>
      </div>

      <div role="tablist" aria-label="Card panels" className="mb-3 flex flex-wrap gap-2">
        {specs.map((s, i) => (
          <button
            key={s.id}
            role="tab"
            aria-selected={i === active}
            className={`btn ${i === active ? "btn-secondary" : "btn-ghost"}`}
            onClick={() => void switchPanel(i)}
          >
            {s.label}
          </button>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-[220px_1fr_260px]">
        {/* Tools */}
        <section aria-label="Add to your card" className="card order-2 flex flex-row flex-wrap gap-2 p-3 lg:order-1 lg:flex-col lg:flex-nowrap">
          <h2 className="hidden text-base font-semibold lg:block">Add</h2>
          <button className="btn btn-secondary justify-start" onClick={addText}>Text</button>
          <button className="btn btn-secondary justify-start" onClick={() => fileInputRef.current?.click()}>Photo</button>
          <input
            ref={fileInputRef}
            type="file"
            accept={ACCEPTED_IMAGE_TYPES.join(",")}
            className="sr-only"
            aria-label="Choose a photo to add"
            onChange={(e) => void onFile(e.target.files?.[0])}
          />
          <button className="btn btn-secondary justify-start" onClick={() => addShape("rect")}>Square</button>
          <button className="btn btn-secondary justify-start" onClick={() => addShape("circle")}>Circle</button>
          <div className="w-full">
            <p className="mb-1 mt-1 hidden text-sm font-semibold text-muted lg:block">Stickers</p>
            <div className="flex flex-wrap gap-2">
              {(Object.keys(stickerPaths) as StickerKind[]).map((k) => (
                <button key={k} className="btn btn-ghost !px-3" onClick={() => addSticker(k)} aria-label={`Add ${stickerLabels[k]} sticker`}>
                  <svg width="22" height="22" viewBox="0 0 100 100" aria-hidden="true">
                    <path d={stickerPaths[k]} fill={k === "leaf" || k === "sun" ? "none" : "currentColor"} stroke="currentColor" strokeWidth="6" strokeLinecap="round" />
                  </svg>
                </button>
              ))}
            </div>
          </div>
          <label className="mt-1 flex w-full items-center justify-between gap-2 text-sm">
            Background
            <input type="color" aria-label="Background colour" value={bg} onChange={(e) => setBackground(e.target.value)} className="h-9 w-12 cursor-pointer rounded border border-border bg-transparent p-0.5" />
          </label>
          <p className="flex w-full items-start gap-2 text-xs text-muted">
            <span aria-hidden="true" className="mt-0.5 inline-block size-3 shrink-0 rounded-sm border-2 border-dashed" style={{ borderColor: "rgba(179,38,30,0.8)" }} />
            The red line is the trim (where the card is cut) and the inner line is the safe area. Keep text and
            photos inside the safe area. These guides never print.
          </p>
        </section>

        {/* Canvas */}
        <section aria-label="Card canvas" className="order-1 min-w-0 lg:order-2">
          <div ref={stageRef} className="flex w-full justify-center rounded-[var(--radius-md)] bg-[color-mix(in_srgb,var(--color-ink)_7%,var(--color-paper))] p-3">
            <div className="relative shadow-[var(--shadow-lift)]" style={{ width: spec.width * scale, height: spec.height * scale }}>
              <canvas ref={canvasElRef} />
              {guides && ready && (
                <div className="pointer-events-none absolute inset-0" aria-hidden="true">
                  <div className="absolute border border-dashed" style={{ inset: 0, borderColor: "rgba(179,38,30,0.0)" }} />
                  <div
                    className="absolute border-2 border-dashed"
                    style={{ left: `${trim.l * 100}%`, right: `${trim.l * 100}%`, top: `${trim.t * 100}%`, bottom: `${trim.t * 100}%`, borderColor: "rgba(179,38,30,0.75)" }}
                  />
                  <div
                    className="absolute border border-dashed"
                    style={{ left: `${safe.l * 100}%`, right: `${safe.l * 100}%`, top: `${safe.t * 100}%`, bottom: `${safe.t * 100}%`, borderColor: "rgba(30,123,75,0.85)" }}
                  />
                </div>
              )}
              {!ready && <p className="absolute inset-0 grid place-items-center text-muted">Loading studio…</p>}
            </div>
          </div>
          <p className="mt-2 text-xs text-muted">
            <span style={{ color: "var(--color-error)" }}>Red dashed</span>: where the card is cut. Anything outside it is trimmed off.{" "}
            <span style={{ color: "var(--color-success)" }}>Green dashed</span>: keep text inside this line. Arrow keys nudge the selected item by 1 mm (hold Shift for 5 mm).
          </p>
          <div aria-live="polite" className="mt-2 space-y-1">
            {warnings.map((w) => (
              <p key={w} className="rounded-[var(--radius-sm)] border border-border bg-surface px-3 py-2 text-sm" style={{ color: "var(--color-warning)" }}>{w}</p>
            ))}
            {status && <p className="text-sm text-muted">{status}</p>}
          </div>
        </section>

        {/* Properties */}
        <section aria-label="Selected item" className="card order-3 space-y-3 p-3">
          <h2 className="text-base font-semibold">{sel.kind ? (isText ? "Text" : sel.kind === "image" ? "Photo" : "Shape") : "Selection"}</h2>
          {!sel.kind && <p className="text-sm text-muted">Click something on the card to change it.</p>}

          {isText && (
            <>
              <label className="block text-sm">
                Font
                <select className="field mt-1" value={sel.fontFamily} onChange={(e) => withActive((o) => (o as Textbox).set({ fontFamily: e.target.value }))}>
                  {editorFonts.map((f) => <option key={f.family} value={f.family}>{f.label}</option>)}
                </select>
              </label>
              <label className="block text-sm">
                Size (pt)
                <input
                  type="number"
                  min={6}
                  max={200}
                  className="field mt-1"
                  value={sel.fontSizePt}
                  onChange={(e) => {
                    const pt = Math.min(200, Math.max(6, Number(e.target.value) || 12));
                    withActive((o) => (o as Textbox).set({ fontSize: pt * PT_TO_PX, scaleX: 1, scaleY: 1 }));
                  }}
                />
              </label>
              <div className="flex flex-wrap gap-2" role="group" aria-label="Text style">
                <button className="btn btn-secondary !px-3" aria-pressed={sel.bold} onClick={() => withActive((o) => (o as Textbox).set({ fontWeight: sel.bold ? "400" : "700" }))}><b>B</b></button>
                <button className="btn btn-secondary !px-3" aria-pressed={sel.italic} onClick={() => withActive((o) => (o as Textbox).set({ fontStyle: sel.italic ? "normal" : "italic" }))}><i>I</i></button>
                {(["left", "center", "right"] as const).map((a) => (
                  <button key={a} className="btn btn-secondary !px-3" aria-pressed={sel.textAlign === a} onClick={() => withActive((o) => (o as Textbox).set({ textAlign: a }))}>
                    {a[0]!.toUpperCase() + a.slice(1)}
                  </button>
                ))}
              </div>
            </>
          )}

          {(isText || sel.kind === "shape") && (
            <label className="flex items-center justify-between text-sm">
              Colour
              <input type="color" aria-label="Colour" value={/^#[0-9a-f]{6}$/i.test(sel.fill) ? sel.fill : "#1f2430"} onChange={(e) => withActive((o) => o.set({ fill: e.target.value }))} className="h-9 w-12 cursor-pointer rounded border border-border bg-transparent p-0.5" />
            </label>
          )}

          {sel.kind && (
            <div className="flex flex-wrap gap-2 border-t border-border pt-3" role="group" aria-label="Arrange">
              <button className="btn btn-ghost" onClick={duplicate}>Duplicate</button>
              <button className="btn btn-ghost" onClick={() => withActive((o, c) => c.bringObjectForward(o))}>Forward</button>
              <button className="btn btn-ghost" onClick={() => withActive((o, c) => c.sendObjectBackwards(o))}>Back</button>
              <button className="btn btn-ghost" onClick={removeSelected} style={{ color: "var(--color-error)" }}>Delete</button>
            </div>
          )}
        </section>
      </div>

      {/* Proof & order */}
      <dialog ref={dialogRef} className="m-auto w-[min(920px,94vw)] rounded-[var(--radius-lg)] border border-border bg-surface p-0 text-ink backdrop:bg-black/50" aria-labelledby="proof-h">
        <div className="max-h-[88dvh] overflow-y-auto p-5 md:p-7">
          <div className="flex items-start justify-between gap-3">
            <h2 id="proof-h" className="text-2xl font-semibold md:text-3xl">Check your proof</h2>
            <button className="btn btn-ghost" onClick={() => dialogRef.current?.close()} aria-label="Close proof">Close</button>
          </div>
          <p className="mt-1 text-sm text-muted">This is what will be printed. The outer edge you see here is trimmed slightly, so keep important things inside the safe area.</p>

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
            {print.priceAvailable ? format(total) : "USD pricing is not configured for this product."}
            {print.priceAvailable && <span className="ml-2 text-sm font-normal text-muted">
              {discount > 0 ? `${discount * 100}% quantity discount applied. ` : ""}Tax and shipping at checkout.
            </span>}
          </p>

          <label className="mt-4 flex items-start gap-2 text-sm">
            <input type="checkbox" className="mt-1" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />
            I have checked the spelling, the photos and the layout. I understand the card is printed as shown.
          </label>

          {orderError && (
            <p role="alert" className="mt-4 text-sm" style={{ color: "var(--color-error)" }}>{orderError}</p>
          )}
          <div className="mt-5 flex flex-wrap items-center gap-3">
            {added ? null : user ? (
              <button className="btn btn-primary" disabled={!print.priceAvailable || !confirmed || !!ordering} onClick={() => void addToCart()}>
                {ordering || "Add to cart"}
              </button>
            ) : (
              <>
                <button className="btn btn-primary" onClick={() => goAuth("login")}>Sign in to order</button>
                <button className="btn btn-secondary" onClick={() => goAuth("signup")}>Create account</button>
                <span className="text-sm text-muted">Your design is saved and waiting for you.</span>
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
