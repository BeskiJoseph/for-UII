"use client";

import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from "react";
import { ActiveSelection, Canvas, Circle, FabricImage, Group, Line, Rect, Shadow, Textbox, Triangle, type FabricObject } from "fabric";
import { PX_PER_MM, type PanelDocument, type PanelSpec } from "@magicalmails/configuration";
import {
  PT_TO_PX, SERIALIZE_PROPS, newObjectId, toHex, toRuntimeObjects, toSavedObjects,
  type ObjData, type SavedObject,
} from "./document";
import { loadStudioFonts, toRuntimeFont, toStableFont } from "./fonts";

export type Kind = "text" | "rect" | "circle" | "triangle" | "line" | "image" | "photo" | "group" | "multi";
export type Align = "left" | "center" | "right";
/** Where to line elements up: to each other when several are selected, otherwise to the card. */
export type ArrangeMode = "left" | "hcenter" | "right" | "top" | "vcenter" | "bottom";
export type Crop = { l: number; t: number; r: number; b: number };

/** What the properties panel needs to know about the selected element. */
export type SelInfo = {
  id: string;
  kind: Kind;
  name: string;
  /** The customer can change this (editable text or a photo area). */
  customer: boolean;
  /** Locked in place: cannot be moved or resized until unlocked. */
  locked: boolean;
  text: string;
  fontLabel: string;
  fontSizePt: number;
  lineHeight: number;
  /** Letter spacing in thousandths of an em. */
  charSpacing: number;
  underline: boolean;
  shadow: boolean;
  fill: string;
  bold: boolean;
  italic: boolean;
  align: Align;
  stroke: string;
  strokeWidth: number;
  opacity: number;
  /** Rectangle corner rounding in design px. */
  cornerRadius: number;
  /** Picture corner mask in percent (50 makes it a circle). */
  radius: number;
  crop: Crop;
  angle: number;
  /** Position and size in millimetres, from the top-left of the artboard (bleed included). */
  xMm: number;
  yMm: number;
  wMm: number;
  hMm: number;
  label: string;
  maxChars: number | null;
  aspectLock: boolean;
  /** How many elements are selected when kind is "multi". */
  count: number;
};

export type LayerInfo = { id: string; name: string; kind: Kind; customer: boolean; hidden: boolean; locked: boolean };

export type EditPatch = Partial<{
  text: string; fontLabel: string; fontSizePt: number; fill: string; bold: boolean; italic: boolean; align: Align;
  lineHeight: number; charSpacing: number; underline: boolean; shadow: boolean;
  stroke: string; strokeWidth: number; opacity: number; cornerRadius: number; radius: number; crop: Crop; angle: number;
  xMm: number; yMm: number; wMm: number; hMm: number;
  name: string; label: string; maxChars: number | null; aspectLock: boolean; customer: boolean; locked: boolean; hidden: boolean;
}>;

export type CanvasHandle = {
  addText(): void;
  addShape(kind: "rect" | "circle" | "triangle" | "line"): void;
  addImage(url: string): Promise<void>;
  replaceImage(url: string): Promise<void>;
  addCustomerText(): void;
  addPhotoArea(): void;
  deleteSelected(): void;
  duplicateSelected(): Promise<void>;
  layer(direction: "forward" | "back"): void;
  flip(axis: "x" | "y"): void;
  fitSelected(mode: "cover" | "contain" | "stretch"): void;
  align(mode: ArrangeMode): void;
  distribute(axis: "x" | "y"): void;
  /** Returns a reason when it cannot group, otherwise null. */
  group(): string | null;
  ungroup(): void;
  setLayerFlag(id: string, flag: "hidden" | "locked", value: boolean): void;
  zoomBy(step: number): void;
  zoomFit(): void;
  undo(): void;
  redo(): void;
  setBackground(hex: string): void;
  patch(p: EditPatch): void;
  selectById(id: string | null): void;
  getDocument(): PanelDocument;
};

type Props = {
  spec: PanelSpec;
  initial: PanelDocument | null;
  /** Uploaded artwork under everything else, or null. */
  artUrl: string | null;
  readOnly?: boolean;
  showGuides?: boolean;
  showRulers?: boolean;
  onSelect: (sel: SelInfo | null) => void;
  onLayers: (layers: LayerInfo[]) => void;
  /** Called whenever the designer changes something. */
  onChange: () => void;
  onHistory: (h: { canUndo: boolean; canRedo: boolean }) => void;
  /** The canvas has loaded its fonts and saved contents and can be edited. */
  onReady: () => void;
  /** Zoom changed (percent), so the page can show it. */
  onZoom?: (percent: number) => void;
};

type Obj = FabricObject & { data?: ObjData };
const dataOf = (o: FabricObject) => (o as Obj).data;
const setData = (o: FabricObject, d: ObjData) => { (o as Obj).data = d; };
const typeOf = (o: FabricObject) => String((o as unknown as { type?: string }).type ?? "").toLowerCase();
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
const round1 = (n: number) => Math.round(n * 10) / 10;

function kindOf(o: FabricObject): Kind {
  if (dataOf(o)?.photo) return "photo";
  const t = typeOf(o);
  if (t === "textbox" || t === "text" || t === "itext") return "text";
  if (t === "circle") return "circle";
  if (t === "triangle") return "triangle";
  if (t === "line") return "line";
  if (t === "image") return "image";
  if (t === "group") return "group";
  return "rect";
}

const DEFAULT_NAME: Record<Kind, string> = {
  text: "Text", rect: "Rectangle", circle: "Circle", triangle: "Triangle", line: "Line", image: "Photo", photo: "Photo area", group: "Group", multi: "Several",
};

const DEFAULT_FONT = "Playfair Display";
const NO_CROP: Crop = { l: 0, t: 0, r: 0, b: 0 };

/** Rounded-corner mask for a picture. The mask is relative to the picture's centre, so it follows every move and resize. */
function applyMask(img: FabricImage, d: ObjData | undefined) {
  const pct = d?.radius ?? 0;
  if (!pct) { img.clipPath = undefined; return; }
  const r = (Math.min(img.width, img.height) * pct) / 100;
  img.clipPath = new Rect({ width: img.width, height: img.height, rx: r, ry: r, originX: "center", originY: "center" });
}

/** Cuts a percentage off each edge of a picture without changing the original file. */
function applyCrop(img: FabricImage, crop: Crop) {
  const el = img.getElement() as HTMLImageElement;
  const nw = el.naturalWidth || el.width;
  const nh = el.naturalHeight || el.height;
  if (!nw || !nh) return;
  const l = clamp(crop.l, 0, 45), r = clamp(crop.r, 0, 45), t = clamp(crop.t, 0, 45), b = clamp(crop.b, 0, 45);
  img.set({ cropX: (nw * l) / 100, cropY: (nh * t) / 100, width: nw * (1 - (l + r) / 100), height: nh * (1 - (t + b) / 100) });
}

/**
 * The mini canvas. Elements are Fabric objects in design px (4px per mm), the same units the customer
 * editor uses, so positions and sizes carry over exactly. The trim and safe-area guides are drawn by the page
 * on top of the canvas and are never part of the saved or printed artwork.
 */
export const DesignCanvas = forwardRef<CanvasHandle, Props>(function DesignCanvas(props, ref) {
  const { spec, initial, artUrl, readOnly = false, showGuides = true, showRulers = true } = props;

  const elRef = useRef<HTMLCanvasElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const cRef = useRef<Canvas | null>(null);
  const bgRef = useRef(initial?.bg ?? "#ffffff");
  const artRef = useRef<FabricImage | null>(null);
  const cb = useRef(props);
  cb.current = props;

  const loading = useRef(true);
  const restoring = useRef(false);
  const hist = useRef<{ stack: string[]; i: number }>({ stack: [], i: -1 });
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** Pink alignment lines shown while dragging, in canvas px. Screen-only, never saved or printed. */
  const snapLines = useRef<{ x: number[]; y: number[] }>({ x: [], y: [] });
  const zoomMul = useRef(1);

  const [scale, setScale] = useState(1);
  const [ready, setReady] = useState(false);

  /* ---------- reading the canvas ---------- */

  const serialise = useCallback((): PanelDocument => {
    const c = cRef.current;
    const objects = c ? ((c.toObject(SERIALIZE_PROPS).objects ?? []) as SavedObject[]) : [];
    return { bg: bgRef.current, objects: toSavedObjects(objects) };
  }, []);

  const describe = useCallback((o: FabricObject): SelInfo => {
    const a = o as unknown as Record<string, unknown>;
    const d = dataOf(o);
    const kind = kindOf(o);
    const sy = typeof a.scaleY === "number" ? a.scaleY : 1;
    return {
      id: d?.id ?? "",
      kind,
      name: d?.name ?? DEFAULT_NAME[kind],
      customer: !!(d?.editable || d?.photo),
      locked: !!d?.locked,
      text: typeof a.text === "string" ? a.text : "",
      fontLabel: toStableFont(String(a.fontFamily ?? DEFAULT_FONT)),
      fontSizePt: Math.round(((typeof a.fontSize === "number" ? a.fontSize : 24) * sy) / PT_TO_PX),
      lineHeight: typeof a.lineHeight === "number" ? round1(a.lineHeight * 100) / 100 : 1.16,
      charSpacing: typeof a.charSpacing === "number" ? Math.round(a.charSpacing) : 0,
      underline: !!a.underline,
      shadow: !!a.shadow,
      fill: toHex(a.fill, kind === "text" ? "#1f2430" : "#d8e4dc"),
      bold: String(a.fontWeight ?? "400") === "bold" || Number(a.fontWeight) >= 600,
      italic: a.fontStyle === "italic",
      align: a.textAlign === "center" || a.textAlign === "right" ? a.textAlign : "left",
      stroke: toHex(a.stroke, "#1f2430"),
      strokeWidth: typeof a.strokeWidth === "number" ? a.strokeWidth : 0,
      opacity: typeof a.opacity === "number" ? a.opacity : 1,
      cornerRadius: typeof a.rx === "number" ? Math.round(a.rx) : 0,
      radius: d?.radius ?? 0,
      crop: d?.crop ?? NO_CROP,
      angle: Math.round(typeof a.angle === "number" ? a.angle : 0),
      xMm: round1((o.left ?? 0) / PX_PER_MM),
      yMm: round1((o.top ?? 0) / PX_PER_MM),
      wMm: round1(o.getScaledWidth() / PX_PER_MM),
      hMm: round1(o.getScaledHeight() / PX_PER_MM),
      label: d?.label ?? (kind === "photo" ? "Photo" : "Message"),
      maxChars: d?.maxChars ?? null,
      aspectLock: !!d?.aspectLock,
      count: 1,
    };
  }, []);

  const emitSelection = useCallback(() => {
    const c = cRef.current;
    if (!c) return;
    const active = c.getActiveObject();
    if (!active) return cb.current.onSelect(null);
    if (active instanceof ActiveSelection) {
      const base = describe(active.getObjects()[0] ?? active);
      return cb.current.onSelect({ ...base, id: "", kind: "multi", count: active.getObjects().length });
    }
    cb.current.onSelect(describe(active));
  }, [describe]);

  const emitLayers = useCallback(() => {
    const c = cRef.current;
    if (!c) return;
    const layers = c
      .getObjects()
      .map((o) => {
        const info = describe(o);
        const label = info.kind === "text" && info.text ? info.text.replace(/\s+/g, " ").slice(0, 26) : info.name;
        return { id: info.id, name: label, kind: info.kind, customer: info.customer, hidden: o.visible === false, locked: info.locked };
      })
      .reverse(); // top-most first, like every design tool
    cb.current.onLayers(layers);
  }, [describe]);

  /* ---------- history ---------- */

  const notifyHistory = useCallback(() => {
    const { stack, i } = hist.current;
    cb.current.onHistory({ canUndo: i > 0, canRedo: i < stack.length - 1 });
  }, []);

  const commit = useCallback(() => {
    if (timer.current) { clearTimeout(timer.current); timer.current = null; }
    if (restoring.current || !cRef.current) return;
    const snap = JSON.stringify(serialise());
    const h = hist.current;
    if (h.stack[h.i] === snap) return;
    h.stack.splice(h.i + 1);
    h.stack.push(snap);
    if (h.stack.length > 60) h.stack.shift();
    h.i = h.stack.length - 1;
    notifyHistory();
  }, [serialise, notifyHistory]);

  /** Something changed: remember it for undo (after a short pause, so dragging is one step) and tell the page. */
  const changed = useCallback(() => {
    if (loading.current || restoring.current) return;
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(commit, 250);
    cb.current.onChange();
    emitLayers();
  }, [commit, emitLayers]);

  /* ---------- keeping the base layers right ---------- */

  const applyBase = useCallback(() => {
    const c = cRef.current;
    if (!c) return;
    c.backgroundColor = bgRef.current;
    c.backgroundImage = artRef.current ?? undefined;
    c.requestRenderAll();
  }, []);

  /**
   * Applies what an element is allowed to do: customer areas cannot rotate (so their saved box always matches what
   * the customer sees), and locked elements cannot move at all.
   */
  const constrain = useCallback((o: FabricObject) => {
    const d = dataOf(o);
    const customer = !!(d?.editable || d?.photo);
    const locked = !!d?.locked;
    const t = typeOf(o);
    // Text, shapes and pictures are placed by their top-left corner. Lines and groups keep Fabric's own origin.
    if (t !== "line" && t !== "group") o.set({ originX: "left", originY: "top" });
    o.set({
      lockRotation: customer || locked,
      lockMovementX: locked, lockMovementY: locked, lockScalingX: locked, lockScalingY: locked,
      hasControls: !locked,
      ...(customer ? { angle: 0 } : {}),
    });
    o.setControlsVisibility({ mtr: !customer && !locked });
    if (o instanceof FabricImage) applyMask(o, d);
    if (readOnly) o.set({ selectable: false, evented: false });
  }, [readOnly]);

  const constrainAll = useCallback(() => {
    cRef.current?.getObjects().forEach(constrain);
  }, [constrain]);

  const fit = useCallback(() => {
    const c = cRef.current;
    const stage = stageRef.current;
    if (!c || !stage) return;
    // Leave room for the rulers beside the artboard.
    const base = Math.min((stage.clientWidth - 56) / spec.width, 720 / spec.height, 1);
    const k = Math.max(0.2, base) * zoomMul.current;
    c.setDimensions({ width: Math.round(spec.width * k), height: Math.round(spec.height * k) });
    c.setZoom(k);
    setScale(k);
    cb.current.onZoom?.(Math.round(zoomMul.current * 100));
  }, [spec.width, spec.height]);

  /* ---------- creating the canvas ---------- */

  useEffect(() => {
    const el = elRef.current;
    if (!el) return;
    let disposed = false;
    loading.current = true;
    const c = new Canvas(el, {
      width: spec.width, height: spec.height, backgroundColor: bgRef.current,
      preserveObjectStacking: true, selection: !readOnly,
    });
    cRef.current = c;

    // Screen-only overlays: a dashed outline around everything the customer can change, and the pink alignment
    // lines while dragging. The print render uses a separate canvas that never runs this.
    c.on("after:render", ({ ctx }) => {
      const vpt = c.viewportTransform;
      const zoom = c.getZoom();
      ctx.save();
      ctx.transform(vpt[0], vpt[1], vpt[2], vpt[3], vpt[4], vpt[5]);
      for (const o of c.getObjects()) {
        const d = dataOf(o);
        if (!d || !(d.editable || d.photo) || o.visible === false) continue;
        ctx.save();
        const m = o.calcTransformMatrix();
        ctx.transform(m[0], m[1], m[2], m[3], m[4], m[5]);
        ctx.setLineDash([7, 5]);
        ctx.lineWidth = 2 / (zoom * Math.max(0.01, Math.abs(o.scaleX ?? 1)));
        ctx.strokeStyle = "#1d5fa8";
        ctx.strokeRect(-o.width / 2, -o.height / 2, o.width, o.height);
        ctx.restore();
      }
      ctx.strokeStyle = "#e0218a";
      ctx.lineWidth = 1 / zoom;
      for (const x of snapLines.current.x) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, spec.height); ctx.stroke(); }
      for (const y of snapLines.current.y) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(spec.width, y); ctx.stroke(); }
      ctx.restore();
    });

    // Snapping: while dragging, edges and centres jump to the card's centre, trim and safe lines, and to other elements.
    c.on("object:moving", (e) => {
      const o = e.target;
      if (!o || readOnly) return;
      const T = 6 / c.getZoom();
      const moving = new Set<FabricObject>(o instanceof ActiveSelection ? o.getObjects() : [o]);
      const xs = [0, spec.width / 2, spec.width, spec.bleed, spec.width - spec.bleed, spec.bleed + spec.safe, spec.width - spec.bleed - spec.safe];
      const ys = [0, spec.height / 2, spec.height, spec.bleed, spec.height - spec.bleed, spec.bleed + spec.safe, spec.height - spec.bleed - spec.safe];
      for (const other of c.getObjects()) {
        if (moving.has(other) || other.visible === false) continue;
        const b = other.getBoundingRect();
        xs.push(b.left, b.left + b.width / 2, b.left + b.width);
        ys.push(b.top, b.top + b.height / 2, b.top + b.height);
      }
      const r = o.getBoundingRect();
      const best = (mine: number[], targets: number[]) => {
        let pick: { d: number; at: number } | null = null;
        for (const a of mine) for (const t of targets) {
          const d = t - a;
          if (Math.abs(d) <= T && (!pick || Math.abs(d) < Math.abs(pick.d))) pick = { d, at: t };
        }
        return pick;
      };
      const bx = best([r.left, r.left + r.width / 2, r.left + r.width], xs);
      const by = best([r.top, r.top + r.height / 2, r.top + r.height], ys);
      if (bx) o.set({ left: (o.left ?? 0) + bx.d });
      if (by) o.set({ top: (o.top ?? 0) + by.d });
      snapLines.current = { x: bx ? [bx.at] : [], y: by ? [by.at] : [] };
    });
    c.on("mouse:up", () => {
      if (snapLines.current.x.length || snapLines.current.y.length) {
        snapLines.current = { x: [], y: [] };
        c.requestRenderAll();
      }
    });

    c.on("selection:created", emitSelection);
    c.on("selection:updated", emitSelection);
    c.on("selection:cleared", emitSelection);
    c.on("object:added", changed);
    c.on("object:removed", changed);
    c.on("text:changed", () => { emitSelection(); changed(); });
    // Live during a corner drag: bake a text box's scale into font size and width immediately, so it never
    // carries a scale. Editing a scaled textbox is what makes characters appear to delete themselves.
    c.on("object:scaling", (e) => {
      const t = e.target;
      if (t instanceof Textbox) {
        t.set({ fontSize: Math.max(6, t.fontSize * (t.scaleY ?? 1)), width: Math.max(20, t.width * (t.scaleX ?? 1)), scaleX: 1, scaleY: 1 });
      }
    });
    c.on("object:modified", (e) => {
      // A final safety net in case a scale slipped through (e.g. keyboard resize): convert it to real size.
      const t = e.target;
      if (t instanceof Textbox && (t.scaleX !== 1 || t.scaleY !== 1)) {
        t.set({ fontSize: t.fontSize * t.scaleY, width: t.width * t.scaleX, scaleX: 1, scaleY: 1 });
        t.setCoords();
        c.requestRenderAll();
      }
      emitSelection();
      changed();
    });

    (async () => {
      await loadStudioFonts();
      if (disposed) return;
      if (initial && initial.objects.length) {
        await c.loadFromJSON({ objects: toRuntimeObjects(initial.objects as SavedObject[]) });
        if (disposed) return;
      }
      bgRef.current = initial?.bg ?? bgRef.current;
      constrainAll();
      applyBase();
      fit();
      loading.current = false;
      hist.current = { stack: [JSON.stringify(serialise())], i: 0 };
      notifyHistory();
      emitLayers();
      setReady(true);
      cb.current.onReady();
    })();

    const ro = new ResizeObserver(fit);
    if (stageRef.current) ro.observe(stageRef.current);
    return () => {
      disposed = true;
      ro.disconnect();
      if (timer.current) clearTimeout(timer.current);
      cRef.current = null;
      void c.dispose();
    };
    // The canvas is created once per mount; the page remounts it (with a key) when the panel changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* ---------- uploaded artwork under the canvas ---------- */

  useEffect(() => {
    if (!ready) return;
    let stale = false;
    (async () => {
      if (!artUrl) { artRef.current = null; applyBase(); return; }
      const img = await FabricImage.fromURL(artUrl, { crossOrigin: "anonymous" }).catch(() => null);
      if (stale || !img) return;
      img.set({
        left: 0, top: 0, originX: "left", originY: "top", selectable: false, evented: false,
        scaleX: spec.width / (img.width || spec.width), scaleY: spec.height / (img.height || spec.height),
      });
      artRef.current = img;
      applyBase();
    })();
    return () => { stale = true; };
  }, [artUrl, ready, applyBase, spec.width, spec.height]);

  /* ---------- actions ---------- */

  const place = useCallback((o: FabricObject, d: ObjData) => {
    const c = cRef.current;
    if (!c || readOnly || loading.current) return;
    setData(o, d);
    constrain(o);
    c.add(o);
    c.setActiveObject(o);
    c.requestRenderAll();
  }, [constrain, readOnly]);

  const textDefaults = useCallback(() => ({
    left: spec.width * 0.1, top: spec.height * 0.4, width: spec.width * 0.8,
    originX: "left" as const, originY: "top" as const,
    fontFamily: toRuntimeFont(DEFAULT_FONT), fontSize: Math.round(28 * PT_TO_PX),
    // Left-aligned and wrapping, so typing flows from the left and long text moves to the next line
    // automatically instead of running off the panel.
    fill: "#1f2430", textAlign: "left" as const, splitByGrapheme: true,
  }), [spec.width, spec.height]);

  const restore = useCallback(async (snap: string) => {
    const c = cRef.current;
    if (!c) return;
    const s = JSON.parse(snap) as PanelDocument;
    restoring.current = true;
    try {
      c.discardActiveObject();
      await c.loadFromJSON({ objects: toRuntimeObjects(s.objects as SavedObject[]) });
      bgRef.current = s.bg;
      constrainAll();
      applyBase();
      emitLayers();
      emitSelection();
      cb.current.onChange();
    } finally {
      restoring.current = false;
    }
  }, [applyBase, constrainAll, emitLayers, emitSelection]);

  /** Runs `fn` on the selected elements as free-standing objects (not inside the selection box), then reselects them. */
  const withSelection = useCallback((fn: (objs: FabricObject[]) => void) => {
    const c = cRef.current;
    if (!c || readOnly) return;
    const objs = c.getActiveObjects().filter((o) => !dataOf(o)?.locked);
    if (!objs.length) return;
    c.discardActiveObject();
    fn(objs);
    objs.forEach((o) => o.setCoords());
    if (objs.length > 1) c.setActiveObject(new ActiveSelection(objs, { canvas: c }));
    else c.setActiveObject(objs[0]!);
    c.requestRenderAll();
    changed();
  }, [readOnly, changed]);

  useImperativeHandle(ref, (): CanvasHandle => ({
    addText() {
      place(new Textbox("Your text", textDefaults()), { id: newObjectId(), name: "Text" });
    },
    addShape(kind) {
      const w = spec.width * 0.4;
      const base = { left: spec.width * 0.3, top: spec.height * 0.3, originX: "left" as const, originY: "top" as const, fill: "#d8e4dc" };
      if (kind === "line") {
        place(new Line([0, 0, w, 0], { left: spec.width * 0.3, top: spec.height * 0.5, originX: "left", originY: "top", stroke: "#1f2430", strokeWidth: 4, strokeUniform: true }), {
          id: newObjectId(), name: "Line",
        });
        return;
      }
      const shape = kind === "rect" ? new Rect({ ...base, width: w, height: w * 0.7 })
        : kind === "circle" ? new Circle({ ...base, radius: w / 2 })
        : new Triangle({ ...base, width: w, height: w * 0.9 });
      place(shape, { id: newObjectId(), name: DEFAULT_NAME[kind] });
    },
    async addImage(url) {
      const c = cRef.current;
      if (!c || readOnly) return;
      const img = await FabricImage.fromURL(url, { crossOrigin: "anonymous" });
      const k = Math.min((spec.width * 0.6) / img.width, (spec.height * 0.6) / img.height, 1);
      img.set({ left: (spec.width - img.width * k) / 2, top: (spec.height - img.height * k) / 2, scaleX: k, scaleY: k, originX: "left", originY: "top" });
      place(img, { id: newObjectId(), name: "Photo" });
    },
    async replaceImage(url) {
      const c = cRef.current;
      const o = c?.getActiveObject();
      if (!c || !(o instanceof FabricImage) || readOnly) return;
      const shownWidth = o.getScaledWidth();
      await o.setSrc(url, { crossOrigin: "anonymous" });
      // Keep the same size on the card whatever the new picture's own size.
      const k = shownWidth / (o.width || shownWidth);
      o.set({ scaleX: k, scaleY: k, cropX: 0, cropY: 0 });
      const d = { ...(dataOf(o) ?? { id: newObjectId() }), crop: NO_CROP };
      setData(o, d);
      applyMask(o, d);
      o.setCoords();
      c.requestRenderAll();
      emitSelection();
      changed();
    },
    addCustomerText() {
      place(new Textbox("Your message here", { ...textDefaults(), top: spec.height * 0.5 }), {
        id: newObjectId(), name: "Editable text", editable: true, label: "Message", maxChars: 120,
      });
    },
    addPhotoArea() {
      const w = spec.width * 0.6;
      place(
        new Rect({
          left: spec.width * 0.2, top: spec.height * 0.15, width: w, height: w * 0.75, originX: "left", originY: "top",
          fill: "rgba(29,95,168,0.12)", stroke: "#1d5fa8", strokeWidth: 2, strokeDashArray: [8, 6],
        }),
        { id: newObjectId(), name: "Photo area", photo: true, label: "Photo" },
      );
    },
    deleteSelected() {
      const c = cRef.current;
      if (!c || readOnly) return;
      const objs = c.getActiveObjects().filter((o) => !dataOf(o)?.locked);
      if (!objs.length) return;
      c.discardActiveObject();
      objs.forEach((o) => c.remove(o));
      c.requestRenderAll();
    },
    async duplicateSelected() {
      const c = cRef.current;
      const o = c?.getActiveObject();
      if (!c || !o || readOnly || o instanceof ActiveSelection) return;
      const clone = await o.clone(SERIALIZE_PROPS);
      const d = dataOf(o);
      clone.set({ left: (o.left ?? 0) + 20, top: (o.top ?? 0) + 20 });
      place(clone, { ...(d ?? { name: "Copy" }), id: newObjectId(), name: `${d?.name ?? "Copy"} copy`, locked: false });
    },
    layer(direction) {
      const c = cRef.current;
      const o = c?.getActiveObject();
      if (!c || !o || readOnly || o instanceof ActiveSelection) return;
      if (direction === "forward") c.bringObjectForward(o); else c.sendObjectBackwards(o);
      c.requestRenderAll();
      changed();
    },
    flip(axis) {
      const c = cRef.current;
      const o = c?.getActiveObject();
      if (!c || !o || readOnly || o instanceof ActiveSelection) return;
      o.set(axis === "x" ? { flipX: !o.flipX } : { flipY: !o.flipY });
      c.requestRenderAll();
      changed();
    },
    fitSelected(mode) {
      const c = cRef.current;
      const o = c?.getActiveObject();
      if (!c || !o || readOnly || o instanceof ActiveSelection || dataOf(o)?.locked) return;
      if (mode === "stretch") {
        if (!(o instanceof Rect)) return;
        o.set({ left: 0, top: 0, width: spec.width, height: spec.height, scaleX: 1, scaleY: 1 });
      } else if (o instanceof FabricImage) {
        // "cover" fills the whole card including the bleed; "contain" shows the whole picture inside it.
        const k = mode === "cover" ? Math.max(spec.width / o.width, spec.height / o.height) : Math.min(spec.width / o.width, spec.height / o.height);
        o.set({ scaleX: k, scaleY: k, left: (spec.width - o.width * k) / 2, top: (spec.height - o.height * k) / 2 });
      } else return;
      o.setCoords();
      c.requestRenderAll();
      emitSelection();
      changed();
    },
    align(mode) {
      withSelection((objs) => {
        const rects = objs.map((o) => o.getBoundingRect());
        // One element lines up to the card; several line up to each other.
        const box = objs.length > 1
          ? {
              left: Math.min(...rects.map((r) => r.left)), top: Math.min(...rects.map((r) => r.top)),
              right: Math.max(...rects.map((r) => r.left + r.width)), bottom: Math.max(...rects.map((r) => r.top + r.height)),
            }
          : { left: 0, top: 0, right: spec.width, bottom: spec.height };
        objs.forEach((o, i) => {
          const r = rects[i]!;
          const dx = mode === "left" ? box.left - r.left : mode === "right" ? box.right - (r.left + r.width) : mode === "hcenter" ? (box.left + box.right) / 2 - (r.left + r.width / 2) : 0;
          const dy = mode === "top" ? box.top - r.top : mode === "bottom" ? box.bottom - (r.top + r.height) : mode === "vcenter" ? (box.top + box.bottom) / 2 - (r.top + r.height / 2) : 0;
          o.set({ left: (o.left ?? 0) + dx, top: (o.top ?? 0) + dy });
        });
      });
    },
    distribute(axis) {
      withSelection((objs) => {
        if (objs.length < 3) return;
        const key = axis === "x" ? "left" : "top";
        const size = axis === "x" ? "width" : "height";
        const items = objs.map((o) => ({ o, r: o.getBoundingRect() })).sort((a, b) => a.r[key] - b.r[key]);
        const first = items[0]!.r[key];
        const last = items[items.length - 1]!.r[key] + items[items.length - 1]!.r[size];
        const gap = (last - first - items.reduce((n, it) => n + it.r[size], 0)) / (items.length - 1);
        let at = first;
        for (const it of items) {
          const delta = at - it.r[key];
          it.o.set(axis === "x" ? { left: (it.o.left ?? 0) + delta } : { top: (it.o.top ?? 0) + delta });
          at += it.r[size] + gap;
        }
      });
    },
    group() {
      const c = cRef.current;
      const sel = c?.getActiveObject();
      if (!c || readOnly || !(sel instanceof ActiveSelection)) return "Select two or more elements to group them.";
      if (sel.getObjects().some((o) => dataOf(o)?.editable || dataOf(o)?.photo)) return "Customer areas cannot be grouped, because the customer edits them one by one.";
      const members = sel.getObjects().slice();
      c.discardActiveObject();
      c.remove(...members);
      const g = new Group(members);
      c.add(g);
      setData(g, { id: newObjectId(), name: "Group" });
      constrain(g);
      c.setActiveObject(g);
      c.requestRenderAll();
      emitSelection();
      changed();
      return null;
    },
    ungroup() {
      const c = cRef.current;
      const g = c?.getActiveObject();
      if (!c || readOnly || !g || typeOf(g) !== "group") return;
      const sel = (g as unknown as { toActiveSelection(): ActiveSelection }).toActiveSelection();
      sel.getObjects().forEach(constrain);
      c.requestRenderAll();
      emitSelection();
      changed();
    },
    setLayerFlag(id, flag, value) {
      const c = cRef.current;
      const o = c?.getObjects().find((x) => dataOf(x)?.id === id);
      if (!c || !o || readOnly) return;
      if (flag === "hidden") {
        o.set({ visible: !value });
        if (value) c.discardActiveObject();
      } else {
        setData(o, { ...(dataOf(o) ?? { id }), locked: value });
        constrain(o);
      }
      c.requestRenderAll();
      emitSelection();
      changed();
    },
    zoomBy(step) {
      zoomMul.current = clamp(Math.round(zoomMul.current * step * 100) / 100, 0.5, 4);
      fit();
    },
    zoomFit() {
      zoomMul.current = 1;
      fit();
    },
    undo() {
      commit();
      const h = hist.current;
      if (h.i <= 0) return;
      h.i -= 1;
      notifyHistory();
      void restore(h.stack[h.i]!);
    },
    redo() {
      const h = hist.current;
      if (h.i >= h.stack.length - 1) return;
      h.i += 1;
      notifyHistory();
      void restore(h.stack[h.i]!);
    },
    setBackground(hex) {
      if (readOnly) return;
      bgRef.current = hex;
      applyBase();
      changed();
    },
    patch(p) {
      const c = cRef.current;
      const o = c?.getActiveObject();
      if (!c || !o || readOnly || o instanceof ActiveSelection) return;
      const d = { ...(dataOf(o) ?? { id: newObjectId() }) };
      const isText = o instanceof Textbox;
      const customer = !!(d.editable || d.photo);
      const set: Record<string, unknown> = {};

      // Text
      if (p.text !== undefined) set.text = p.text;
      if (p.fontLabel !== undefined) set.fontFamily = toRuntimeFont(p.fontLabel);
      if (p.fontSizePt !== undefined) Object.assign(set, { fontSize: clamp(p.fontSizePt, 6, 300) * PT_TO_PX, scaleX: 1, scaleY: 1 });
      if (p.bold !== undefined) set.fontWeight = p.bold ? "700" : "400";
      if (p.italic !== undefined) set.fontStyle = p.italic ? "italic" : "normal";
      if (p.align !== undefined) set.textAlign = p.align;
      if (p.lineHeight !== undefined) set.lineHeight = clamp(p.lineHeight, 0.6, 3);
      if (p.charSpacing !== undefined) set.charSpacing = clamp(p.charSpacing, -100, 1000);
      if (p.underline !== undefined) set.underline = p.underline;
      // A soft print-safe shadow: dark, partly see-through, no hard edge.
      if (p.shadow !== undefined) set.shadow = p.shadow ? new Shadow({ color: "rgba(0,0,0,0.35)", blur: 8, offsetX: 3, offsetY: 3 }) : null;

      // Look
      if (p.fill !== undefined) set.fill = p.fill;
      if (p.stroke !== undefined) set.stroke = p.stroke;
      if (p.strokeWidth !== undefined) set.strokeWidth = Math.max(0, p.strokeWidth);
      if (p.opacity !== undefined) set.opacity = clamp(p.opacity, 0.05, 1);
      if (p.cornerRadius !== undefined && o instanceof Rect) Object.assign(set, { rx: Math.max(0, p.cornerRadius), ry: Math.max(0, p.cornerRadius) });
      if (p.angle !== undefined && !customer) set.angle = clamp(p.angle, -180, 180);

      // Position and size, in millimetres. Pictures keep their proportions unless both sides are given.
      if (p.xMm !== undefined) set.left = p.xMm * PX_PER_MM;
      if (p.yMm !== undefined) set.top = p.yMm * PX_PER_MM;
      const rawW = o.width || 0;
      const rawH = o.height || 0;
      const isImage = o instanceof FabricImage;
      const ratio = (o.scaleX || 1) !== 0 ? (o.scaleY || 1) / (o.scaleX || 1) : 1;
      if (p.wMm !== undefined && rawW > 0) {
        const w = Math.max(1, p.wMm * PX_PER_MM);
        if (isText) set.width = w;
        else {
          set.scaleX = w / rawW;
          if (isImage && p.hMm === undefined) set.scaleY = (w / rawW) * ratio;
        }
      }
      if (p.hMm !== undefined && rawH > 0 && !isText) {
        const h = Math.max(1, p.hMm * PX_PER_MM);
        set.scaleY = h / rawH;
        if (isImage && p.wMm === undefined) set.scaleX = h / rawH / ratio;
      }

      o.set(set);

      // Picture crop and mask
      if (o instanceof FabricImage) {
        if (p.crop !== undefined) {
          d.crop = { l: clamp(p.crop.l, 0, 45), t: clamp(p.crop.t, 0, 45), r: clamp(p.crop.r, 0, 45), b: clamp(p.crop.b, 0, 45) };
          applyCrop(o, d.crop);
        }
        if (p.radius !== undefined) d.radius = clamp(p.radius, 0, 50);
      }

      // What the element is for
      if (p.name !== undefined) d.name = p.name.slice(0, 40);
      if (p.label !== undefined) d.label = p.label.slice(0, 60);
      if (p.maxChars !== undefined) d.maxChars = p.maxChars === null ? undefined : Math.min(500, Math.max(1, Math.round(p.maxChars)));
      if (p.aspectLock !== undefined) d.aspectLock = p.aspectLock;
      if (p.customer !== undefined && typeOf(o) === "textbox") {
        d.editable = p.customer;
        if (p.customer && !d.label) d.label = "Message";
      }
      if (p.locked !== undefined) d.locked = p.locked;
      if (p.hidden !== undefined) {
        o.set({ visible: !p.hidden });
        if (p.hidden) c.discardActiveObject();
      }
      setData(o, d);
      constrain(o);
      o.setCoords();
      c.requestRenderAll();
      emitSelection();
      changed();
    },
    selectById(id) {
      const c = cRef.current;
      if (!c) return;
      if (id === null) { c.discardActiveObject(); c.requestRenderAll(); return; }
      const o = c.getObjects().find((x) => dataOf(x)?.id === id);
      if (o && !readOnly && o.visible !== false) { c.setActiveObject(o); c.requestRenderAll(); }
    },
    getDocument: serialise,
  }), [place, textDefaults, spec.width, spec.height, readOnly, changed, commit, notifyHistory, restore, applyBase, constrain, emitSelection, serialise, withSelection, fit]);

  /* ---------- keyboard ---------- */

  useEffect(() => {
    if (readOnly) return;
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable)) return;
      const c = cRef.current;
      if (!c) return;
      const active = c.getActiveObject();
      if (active instanceof Textbox && active.isEditing) return;
      const mod = e.ctrlKey || e.metaKey;
      const handle = ref as React.RefObject<CanvasHandle | null>;
      const key = e.key.toLowerCase();
      if (e.key === "Delete" || e.key === "Backspace") { handle.current?.deleteSelected(); e.preventDefault(); }
      else if (e.key === "Escape") { handle.current?.selectById(null); }
      else if (mod && key === "z") { if (e.shiftKey) handle.current?.redo(); else handle.current?.undo(); e.preventDefault(); }
      else if (mod && key === "y") { handle.current?.redo(); e.preventDefault(); }
      else if (mod && key === "d") { void handle.current?.duplicateSelected(); e.preventDefault(); }
      else if (mod && key === "g") { if (e.shiftKey) handle.current?.ungroup(); else handle.current?.group(); e.preventDefault(); }
      else if (active && e.key.startsWith("Arrow")) {
        if (dataOf(active)?.locked) return;
        const step = e.shiftKey ? 10 : 1;
        const dx = e.key === "ArrowLeft" ? -step : e.key === "ArrowRight" ? step : 0;
        const dy = e.key === "ArrowUp" ? -step : e.key === "ArrowDown" ? step : 0;
        active.set({ left: (active.left ?? 0) + dx, top: (active.top ?? 0) + dy });
        active.setCoords();
        c.requestRenderAll();
        changed();
        e.preventDefault();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [readOnly, ref, changed]);

  const trim = spec.bleed * scale;
  const safe = (spec.bleed + spec.safe) * scale;
  return (
    <div ref={stageRef} className="flex max-h-[80vh] w-full overflow-auto rounded-[var(--radius-md)] bg-[color-mix(in_srgb,var(--color-ink)_7%,var(--color-paper))] p-3">
      <div className="m-auto pl-5 pt-5">
        <div style={{ width: spec.width * scale, height: spec.height * scale }} className="relative shadow-[var(--shadow-lift)]">
          <canvas ref={elRef} />
          {showRulers && <Ruler spec={spec} scale={scale} axis="x" />}
          {showRulers && <Ruler spec={spec} scale={scale} axis="y" />}
          {showGuides && (
            <div aria-hidden className="pointer-events-none absolute inset-0 z-10">
              <div className="absolute border border-dashed" style={{ inset: trim, borderColor: "rgba(200,40,30,0.75)" }} />
              <div className="absolute border border-dashed" style={{ inset: safe, borderColor: "rgba(30,123,75,0.75)" }} />
            </div>
          )}
          {!ready && <p className="absolute inset-0 z-20 grid place-items-center bg-white/70 text-sm text-muted" role="status">Loading the canvas…</p>}
        </div>
      </div>
    </div>
  );
});

/** A ruler along one edge, in millimetres from the trim line (the red line), so it reads like the finished card. */
function Ruler({ spec, scale, axis }: { spec: PanelSpec; scale: number; axis: "x" | "y" }) {
  const vertical = axis === "y";
  const bleedMm = spec.bleed / PX_PER_MM;
  const lengthMm = (vertical ? spec.height : spec.width) / PX_PER_MM;
  const ticks: number[] = [];
  for (let m = 0; m <= lengthMm - bleedMm; m += 5) ticks.push(m);
  const at = (m: number) => (m + bleedMm) * PX_PER_MM * scale;
  const length = lengthMm * PX_PER_MM * scale;
  return (
    <svg
      aria-hidden
      className="pointer-events-none absolute text-[9px] text-muted"
      style={vertical ? { left: -18, top: 0, width: 16, height: length } : { top: -18, left: 0, width: length, height: 16 }}
    >
      {ticks.map((m) => {
        const major = m % 10 === 0;
        const p = at(m);
        return (
          <g key={m}>
            {vertical
              ? <line x1={major ? 6 : 11} x2={16} y1={p} y2={p} stroke="currentColor" strokeWidth={1} />
              : <line y1={major ? 6 : 11} y2={16} x1={p} x2={p} stroke="currentColor" strokeWidth={1} />}
            {major && m % 20 === 0 && (vertical
              ? <text x={0} y={p + 3} fill="currentColor">{m}</text>
              : <text y={9} x={p + 2} fill="currentColor">{m}</text>)}
          </g>
        );
      })}
    </svg>
  );
}
